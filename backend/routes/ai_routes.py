import os
import json
from datetime import datetime, timedelta
from typing import Optional, List
import httpx
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from database import get_db

router = APIRouter(prefix="/api/ai", tags=["AI Support Agent"])

# In-memory storage for runtime key if set via UI or environment
_RUNTIME_GEMINI_KEY: Optional[str] = os.getenv("GEMINI_API_KEY", None)

class ChatHistoryItem(BaseModel):
    role: str # "user" or "model" or "assistant"
    content: str

class AiChatRequest(BaseModel):
    message: str
    customer_id: Optional[str] = None
    history: Optional[List[ChatHistoryItem]] = []
    api_key: Optional[str] = None

class AiConfigUpdateRequest(BaseModel):
    api_key: str

def get_effective_gemini_key(override_key: Optional[str] = None) -> Optional[str]:
    global _RUNTIME_GEMINI_KEY
    if override_key and override_key.strip():
        return override_key.strip()
    if _RUNTIME_GEMINI_KEY and _RUNTIME_GEMINI_KEY.strip():
        return _RUNTIME_GEMINI_KEY.strip()
    env_key = os.getenv("GEMINI_API_KEY", "").strip()
    return env_key if env_key else None

def build_telecom_context(customer_id: Optional[str] = None) -> dict:
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. Plans Catalog
        cursor.execute("SELECT plan_id, plan_name, monthly_charge, data_limit_gb, call_minutes, sms_limit, validity_days FROM service_plan_master WHERE plan_status = 'Active' ORDER BY monthly_charge ASC")
        plans = [dict(r) for r in cursor.fetchall()]
        
        # 2. FAQs
        cursor.execute("SELECT category, question, answer FROM faq_articles LIMIT 20")
        faqs = [dict(r) for r in cursor.fetchall()]
        
        # 3. Customer Info (if customer_id provided)
        customer_info = None
        if customer_id:
            cursor.execute("SELECT customer_id, name, email, phone_no, active_plan_id, plan_subscribed_date, account_status FROM customer_master WHERE customer_id = ?", (customer_id,))
            c_row = cursor.fetchone()
            if c_row:
                cust = dict(c_row)
                
                # Active plan details
                active_plan = None
                remaining_days = 0
                expiry_date = None
                if cust["active_plan_id"]:
                    cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (cust["active_plan_id"],))
                    p = cursor.fetchone()
                    if p:
                        active_plan = dict(p)
                        if cust["plan_subscribed_date"]:
                            try:
                                sub_dt = datetime.strptime(cust["plan_subscribed_date"], "%Y-%m-%d %H:%M:%S")
                                elapsed = (datetime.now() - sub_dt).days
                                remaining_days = max(0, active_plan["validity_days"] - elapsed)
                                expiry_date = (sub_dt + timedelta(days=active_plan["validity_days"])).strftime("%Y-%m-%d")
                            except Exception:
                                pass
                
                # Usage
                cursor.execute("SELECT SUM(data_mb) as total_data_mb, SUM(call_minutes) as total_mins, SUM(sms_count) as total_sms, SUM(excess_data_mb) as excess_data FROM usage_record WHERE customer_id = ?", (customer_id,))
                usg = cursor.fetchone()
                
                # Unpaid bills
                cursor.execute("SELECT bill_id, billing_month, total_amount, due_date FROM bill_master WHERE customer_id = ? AND payment_status = 'Unpaid'", (customer_id,))
                unpaid_bills = [dict(r) for r in cursor.fetchall()]
                
                # Open tickets
                cursor.execute("SELECT ticket_id, category, subject, status, agent_id, resolution_notes FROM support_ticket WHERE customer_id = ? AND status IN ('Open', 'In Progress', 'Waiting')", (customer_id,))
                open_tickets = [dict(r) for r in cursor.fetchall()]
                
                customer_info = {
                    "name": cust["name"],
                    "customer_id": cust["customer_id"],
                    "phone": cust["phone_no"],
                    "active_plan": active_plan["plan_name"] if active_plan else "None",
                    "plan_charge": f"₹{active_plan['monthly_charge']}" if active_plan else "N/A",
                    "plan_data_limit_gb": active_plan["data_limit_gb"] if active_plan else 0,
                    "remaining_days": remaining_days,
                    "valid_until": expiry_date or "N/A",
                    "data_used_gb": round((usg["total_data_mb"] or 0) / 1024, 2) if usg else 0,
                    "voice_minutes_used": usg["total_mins"] or 0 if usg else 0,
                    "sms_used": usg["total_sms"] or 0 if usg else 0,
                    "unpaid_bills_count": len(unpaid_bills),
                    "unpaid_bills": unpaid_bills,
                    "open_tickets": open_tickets
                }

    return {
        "plans": plans,
        "faqs": faqs,
        "customer": customer_info
    }

def generate_local_fallback_answer(message: str, context_data: dict) -> str:
    msg_lower = message.lower()
    cust = context_data.get("customer")
    plans = context_data.get("plans", [])
    faqs = context_data.get("faqs", [])

    # 1. Balance & Validity Query
    if any(k in msg_lower for k in ["balance", "validity", "remaining", "data left", "quota", "expire", "current plan", "active plan"]):
        if cust and cust.get("active_plan") != "None":
            return (
                f"📊 **Your Active Plan Summary:**\n"
                f"- **Current Plan:** {cust['active_plan']}\n"
                f"- **Validity Remaining:** **{cust['remaining_days']} day(s)** (Valid until {cust['valid_until']})\n"
                f"- **Data Consumed:** {cust['data_used_gb']} GB of {cust['plan_data_limit_gb']} GB\n"
                f"- **Voice Minutes Used:** {cust['voice_minutes_used']} mins\n\n"
                f"*You can manage your subscription under the **Service Plans** tab.*"
            )
        elif cust:
            return "You do not currently have an active plan. Please navigate to the **Service Plans** tab to subscribe and activate 5G services."
        else:
            return "Please log in to your Customer account to view your personalized plan balance and data quota."

    # 2. Bill & Payment Query
    if any(k in msg_lower for k in ["bill", "unpaid", "due", "pay", "invoice", "payment", "late fee"]):
        if cust:
            unpaid = cust.get("unpaid_bills", [])
            if unpaid:
                bill_list = "\n".join([f"- **{b['billing_month']}**: ₹{b['total_amount']:.2f} (Due: {b['due_date']})" for b in unpaid])
                return (
                    f"💳 **Outstanding Unpaid Bills:**\n"
                    f"You have **{len(unpaid)} unpaid invoice(s)**:\n"
                    f"{bill_list}\n\n"
                    f"Please navigate to **Bills & Payments** tab and click **Pay Now** to settle pending dues via UPI or Card."
                )
            else:
                return "✅ You have **no pending unpaid bills**! Your account is completely in good standing."
        return "You can view itemised invoices and make instant UPI/Card payments under the **Bills & Payments** tab."

    # 3. Plan Recommendations Query
    if any(k in msg_lower for k in ["recommend", "best plan", "which plan", "plans", "pricing", "cost", "cheapest", "fastest", "fiber", "5g"]):
        plan_bullets = "\n".join([
            f"- **{p['plan_name']}**: ₹{p['monthly_charge']} • **{p['data_limit_gb']} GB Data** • {p['validity_days']} Days ({p['call_minutes']} mins call)"
            for p in plans[:4]
        ])
        return (
            f"🚀 **Recommended Telecom Plans:**\n"
            f"{plan_bullets}\n\n"
            f"💡 **Suggestion:** For everyday browsing, **5G Unlimited Starter** (₹399) is ideal. For streaming and power usage, check out **5G Super Saver** (₹699) or **Ultra Fiber Gigabit** (₹1499)!"
        )

    # 4. Support Ticket Query
    if any(k in msg_lower for k in ["ticket", "complaint", "issue", "agent", "support ticket", "escalat"]):
        if cust and cust.get("open_tickets"):
            tickets = cust.get("open_tickets", [])
            t_list = "\n".join([f"- **{t['ticket_id']}** ({t['category']}): Status: `{t['status']}` - '{t['subject']}'" for t in tickets])
            return (
                f"🎫 **Your Active Support Tickets:**\n"
                f"{t_list}\n\n"
                f"Our specialized engineers are actively reviewing your request. You can track progress under **Support Tickets** tab."
            )
        return "To raise a new support request, go to the **Support Tickets** tab and submit a ticket. Our smart auto-assignment system will route it to the best available engineer!"

    # 5. FAQ Matching Query
    for faq in faqs:
        words = [w for w in faq["question"].lower().split() if len(w) > 3]
        if sum(1 for w in words if w in msg_lower) >= 2:
            return f"💡 **From Knowledgebase ({faq['category']}):**\n**Q:** {faq['question']}\n\n**A:** {faq['answer']}"

    # Default Helpful Response
    return (
        "Hello! I am **Aura**, your Telecom AI Assistant.\n\n"
        "I can help you with:\n"
        "- 📊 Checking your live 5G data balance & validity\n"
        "- 🚀 Recommending the best service plan for your needs\n"
        "- 💳 Checking unpaid bills & payment instructions\n"
        "- 🛠️ Troubleshooting network, billing, or device issues\n"
        "- 🎫 Raising and tracking support tickets\n\n"
        "*What would you like assistance with today?*"
    )

@router.get("/config")
def get_ai_config():
    key = get_effective_gemini_key()
    return {
        "has_api_key": bool(key),
        "model": "gemini-1.5-flash",
        "system_name": "Aura Telecom AI Assistant",
        "author": "Soudish Laha (Roll 13000124127)"
    }

@router.post("/config")
def update_ai_config(req: AiConfigUpdateRequest):
    global _RUNTIME_GEMINI_KEY
    _RUNTIME_GEMINI_KEY = req.api_key.strip() if req.api_key else None
    return {
        "message": "Gemini API key updated successfully",
        "has_api_key": bool(_RUNTIME_GEMINI_KEY)
    }

@router.post("/chat")
def chat_with_ai(req: AiChatRequest):
    # 1. Fetch live custom context
    context_data = build_telecom_context(req.customer_id)
    
    # 2. Determine Gemini API Key
    effective_key = get_effective_gemini_key(req.api_key)
    
    # If no key configured, use intelligent custom-data fallback
    if not effective_key:
        fallback_reply = generate_local_fallback_answer(req.message, context_data)
        return {
            "reply": fallback_reply,
            "engine": "custom-telecom-data-engine",
            "has_gemini_key": False,
            "note": "Running on Custom Data Engine. Add your Google Gemini API key in settings for generative AI dialogue."
        }

    # 3. Call Google Gemini API
    # Prepare system instruction and context
    system_text = (
        "You are 'Aura', the intelligent, polite, and authoritative AI Customer Support Assistant for the Telecom Customer Support System.\n"
        "Project Author: Soudish Laha (Roll 13000124127).\n\n"
        "You have direct real-time access to our verified telecom database:\n\n"
        f"### OFFICIAL SERVICE PLANS CATALOG:\n{json.dumps(context_data['plans'], indent=2)}\n\n"
        f"### OFFICIAL FAQ KNOWLEDGEBASE:\n{json.dumps(context_data['faqs'], indent=2)}\n\n"
    )
    if context_data.get("customer"):
        system_text += f"### LOGGED-IN CUSTOMER ACCOUNT DATA:\n{json.dumps(context_data['customer'], indent=2)}\n\n"

    system_text += (
        "INSTRUCTIONS & RULES:\n"
        "1. Prioritize answering based on the verified telecom database and customer data provided above.\n"
        "2. If the user asks about remaining validity, data quota, or bills, quote their exact account figures.\n"
        "3. When recommending plans, cite real plans, prices in INR (₹), validity, and features from the catalog.\n"
        "4. If troubleshooting technical issues, refer to the FAQ guidelines. If unresolved, advise them to raise a ticket under the appropriate category.\n"
        "5. Respond in concise, friendly, and structured Markdown with bullet points where appropriate."
    )

    # Format history
    contents = []
    if req.history:
        for h in req.history[-6:]:
            role = "model" if h.role in ["model", "assistant"] else "user"
            contents.append({
                "role": role,
                "parts": [{"text": h.content}]
            })
    contents.append({
        "role": "user",
        "parts": [{"text": req.message}]
    })

    payload = {
        "systemInstruction": {
            "parts": [{"text": system_text}]
        },
        "contents": contents,
        "generationConfig": {
            "temperature": 0.4,
            "maxOutputTokens": 1000
        }
    }

    # Try calling Google Gemini (support fallback model if 1.5 is rate-limited)
    models_to_try = ["gemini-1.5-flash", "gemini-2.0-flash", "gemini-1.5-pro"]
    last_error = None

    for model_name in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={effective_key}"
        try:
            with httpx.Client(timeout=18.0) as client:
                res = client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    candidates = data.get("candidates", [])
                    if candidates and "content" in candidates[0] and "parts" in candidates[0]["content"]:
                        answer = candidates[0]["content"]["parts"][0].get("text", "")
                        return {
                            "reply": answer,
                            "engine": f"google-gemini-{model_name}",
                            "has_gemini_key": True
                        }
                else:
                    error_detail = res.text
                    try:
                        error_detail = res.json().get("error", {}).get("message", res.text)
                    except Exception:
                        pass
                    last_error = f"Gemini API returned status {res.status_code}: {error_detail}"
        except Exception as e:
            last_error = str(e)

    # If Gemini API call failed (e.g. invalid key or network block), gracefully fallback to custom data engine
    fallback_reply = generate_local_fallback_answer(req.message, context_data)
    return {
        "reply": fallback_reply,
        "engine": "custom-telecom-data-engine (fallback)",
        "has_gemini_key": True,
        "warning": f"Gemini API call failed ({last_error}). Reverted to Custom Telecom Knowledge Engine."
    }
