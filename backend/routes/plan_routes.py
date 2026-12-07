import uuid
import random
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from database import get_db
from models import (
    PlanCreateRequest, PlanUpdateRequest, PlanSubscribeRequest, PlanChangeRequest, PlanCheckoutRequest
)
from auth import get_current_user_from_token
from notifications import dispatch_notification

router = APIRouter(prefix="/api/plans", tags=["Plan Management"])

# --- Plan Administration (Admin) ---
@router.get("")
def list_plans(include_inactive: bool = False):
    with get_db() as conn:
        cursor = conn.cursor()
        if include_inactive:
            cursor.execute("SELECT * FROM service_plan_master ORDER BY monthly_charge ASC")
        else:
            cursor.execute("SELECT * FROM service_plan_master WHERE plan_status = 'Active' ORDER BY monthly_charge ASC")
        rows = cursor.fetchall()
        return [dict(r) for r in rows]

@router.get("/{plan_id}")
def get_plan(plan_id: str):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (plan_id,))
        plan = cursor.fetchone()
        if not plan:
            raise HTTPException(status_code=404, detail="Plan ID not found")
        return dict(plan)

@router.post("")
def create_plan(req: PlanCreateRequest, current_user: dict = Depends(get_current_user_from_token)):
    if current_user["role"] != "Administrator":
        raise HTTPException(status_code=403, detail="Access denied. Only Administrators can create plans.")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT plan_id FROM service_plan_master WHERE plan_name = ?", (req.plan_name,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Duplicate plan name: A plan with this name already exists")
        
        plan_id = f"PLAN-{uuid.uuid4().hex[:6].upper()}"
        cursor.execute("""
        INSERT INTO service_plan_master
        (plan_id, plan_name, monthly_charge, data_limit_gb, call_minutes, sms_limit, validity_days, plan_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (plan_id, req.plan_name, req.monthly_charge, req.data_limit_gb, req.call_minutes, req.sms_limit, req.validity_days, req.plan_status or "Active"))
        
        return {
            "message": "Plan added successfully",
            "plan_id": plan_id,
            "plan_name": req.plan_name
        }

@router.put("/{plan_id}")
def update_plan(plan_id: str, req: PlanUpdateRequest, current_user: dict = Depends(get_current_user_from_token)):
    if current_user["role"] != "Administrator":
        raise HTTPException(status_code=403, detail="Access denied. Only Administrators can update plans.")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (plan_id,))
        existing = cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Plan ID not found")
        
        if req.plan_name and req.plan_name != existing["plan_name"]:
            cursor.execute("SELECT plan_id FROM service_plan_master WHERE plan_name = ? AND plan_id != ?", (req.plan_name, plan_id))
            if cursor.fetchone():
                raise HTTPException(status_code=400, detail="Duplicate plan name: A plan with this name already exists")
        
        new_name = req.plan_name if req.plan_name is not None else existing["plan_name"]
        new_charge = req.monthly_charge if req.monthly_charge is not None else existing["monthly_charge"]
        new_data = req.data_limit_gb if req.data_limit_gb is not None else existing["data_limit_gb"]
        new_calls = req.call_minutes if req.call_minutes is not None else existing["call_minutes"]
        new_sms = req.sms_limit if req.sms_limit is not None else existing["sms_limit"]
        new_validity = req.validity_days if req.validity_days is not None else existing["validity_days"]
        new_status = req.plan_status if req.plan_status is not None else existing["plan_status"]
        
        if new_charge < 0 or new_data < 0 or new_calls < 0 or new_sms < 0 or new_validity <= 0:
            raise HTTPException(status_code=400, detail="Negative or invalid numeric value provided")
        
        cursor.execute("""
        UPDATE service_plan_master
        SET plan_name = ?, monthly_charge = ?, data_limit_gb = ?, call_minutes = ?, sms_limit = ?, validity_days = ?, plan_status = ?
        WHERE plan_id = ?
        """, (new_name, new_charge, new_data, new_calls, new_sms, new_validity, new_status, plan_id))
        
        return {
            "message": "Plan updated successfully",
            "plan_id": plan_id
        }

@router.patch("/{plan_id}/toggle-status")
def toggle_plan_status(plan_id: str, current_user: dict = Depends(get_current_user_from_token)):
    if current_user["role"] != "Administrator":
        raise HTTPException(status_code=403, detail="Access denied")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT plan_status FROM service_plan_master WHERE plan_id = ?", (plan_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Plan ID not found")
        
        new_status = "Inactive" if row["plan_status"] == "Active" else "Active"
        cursor.execute("UPDATE service_plan_master SET plan_status = ? WHERE plan_id = ?", (new_status, plan_id))
        return {"message": f"Plan status updated to {new_status}", "plan_id": plan_id, "plan_status": new_status}

# --- Plan Subscription (Customer) ---
@router.get("/status/{customer_id}")
def get_customer_plan_status(customer_id: str, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT customer_id, name, account_status, active_plan_id, plan_subscribed_date FROM customer_master WHERE customer_id = ?", (customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        
        cursor.execute("SELECT COUNT(*) as unpaid_count FROM bill_master WHERE customer_id = ? AND payment_status = 'Unpaid'", (customer_id,))
        unpaid_count = cursor.fetchone()["unpaid_count"]
        
        active_plan = None
        days_elapsed = 0
        days_remaining = 0
        expiry_date = None
        is_mid_cycle = False
        
        if cust["active_plan_id"]:
            cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (cust["active_plan_id"],))
            p_row = cursor.fetchone()
            if p_row:
                active_plan = dict(p_row)
                if cust["plan_subscribed_date"]:
                    try:
                        sub_dt = datetime.strptime(cust["plan_subscribed_date"], "%Y-%m-%d %H:%M:%S")
                        elapsed = (datetime.now() - sub_dt).days
                        validity = active_plan.get("validity_days", 30)
                        days_elapsed = max(0, elapsed)
                        days_remaining = max(0, validity - elapsed)
                        exp_dt = sub_dt + timedelta(days=validity)
                        expiry_date = exp_dt.strftime("%Y-%m-%d")
                        is_mid_cycle = (days_remaining > 0)
                    except Exception:
                        pass
                        
        return {
            "customer_id": customer_id,
            "has_active_plan": bool(cust["active_plan_id"] and active_plan),
            "active_plan": active_plan,
            "plan_subscribed_date": cust["plan_subscribed_date"],
            "days_elapsed": days_elapsed,
            "days_remaining": days_remaining,
            "expiry_date": expiry_date,
            "is_mid_cycle": is_mid_cycle,
            "has_unpaid_bills": unpaid_count > 0,
            "unpaid_bills_count": unpaid_count
        }

def validate_plan_checkout(cursor, customer_id: str, plan_id: str, forfeit_existing_plan: bool):
    """Validate customer eligibility, unpaid dues, target plan, and payable total."""
    cursor.execute("SELECT account_status, active_plan_id, plan_subscribed_date FROM customer_master WHERE customer_id = ?", (customer_id,))
    cust = cursor.fetchone()
    if not cust:
        raise HTTPException(status_code=404, detail="Customer not found")

    if cust["account_status"] != "Active":
        raise HTTPException(status_code=400, detail="Account is not active")

    cursor.execute("SELECT COUNT(*) as unpaid_count FROM bill_master WHERE customer_id = ? AND payment_status = 'Unpaid'", (customer_id,))
    unpaid = cursor.fetchone()["unpaid_count"]
    if unpaid > 0:
        raise HTTPException(status_code=400, detail=f"Unpaid bill pending: You have {unpaid} unpaid bill(s). Please clear pending dues before subscribing or switching plans.")

    cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (plan_id,))
    target_plan = cursor.fetchone()
    if not target_plan or target_plan["plan_status"] != "Active":
        raise HTTPException(status_code=400, detail="Plan is inactive or not found")

    if cust["active_plan_id"] == plan_id:
        raise HTTPException(status_code=400, detail="Customer is already subscribed to this plan")

    is_switching = bool(cust["active_plan_id"])
    prev_plan_name = None
    if is_switching and cust["active_plan_id"]:
        cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (cust["active_plan_id"],))
        prev_plan = cursor.fetchone()
        if prev_plan:
            prev_plan_name = prev_plan["plan_name"]
            if cust["plan_subscribed_date"]:
                try:
                    sub_dt = datetime.strptime(cust["plan_subscribed_date"], "%Y-%m-%d %H:%M:%S")
                    elapsed = (datetime.now() - sub_dt).days
                    remaining = max(0, prev_plan["validity_days"] - elapsed)
                    if remaining > 0 and not forfeit_existing_plan:
                        raise HTTPException(
                            status_code=400,
                            detail=f"Active plan in progress: You have {remaining} day(s) remaining on '{prev_plan['plan_name']}'. Mid-cycle plan switching requires confirming forfeiture of remaining days and quota."
                        )
                except HTTPException:
                    raise
                except Exception:
                    pass

    base_charge = float(target_plan["monthly_charge"])
    tax_amount = round(base_charge * 0.18, 2)
    total_payable = round(base_charge + tax_amount, 2)
    return target_plan, is_switching, prev_plan_name, base_charge, tax_amount, total_payable

def finalize_plan_checkout(
    cursor,
    customer_id: str,
    target_plan,
    amount: float,
    base_charge: float,
    tax_amount: float,
    payment_mode: str,
    transaction_id: Optional[str] = None,
):
    """Record paid subscription invoice, payment master entry, and activate plan."""
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    bill_id = f"BILL-PLN-{uuid.uuid4().hex[:6].upper()}"
    payment_id = f"PAY-{uuid.uuid4().hex[:8].upper()}"
    txn_id = transaction_id or f"TXN-{random.randint(10000000, 99999999)}"
    billing_month = f"{datetime.now().strftime('%Y-%m')}-PLN-{uuid.uuid4().hex[:4].upper()}"
    due_date = (datetime.now() + timedelta(days=target_plan["validity_days"])).strftime("%Y-%m-%d")

    cursor.execute("""
    INSERT INTO bill_master
    (bill_id, customer_id, billing_month, plan_charge, excess_charge, tax_amount, late_fee, total_amount, due_date, payment_status, paid_date)
    VALUES (?, ?, ?, ?, 0.0, ?, 0.0, ?, ?, 'Paid', ?)
    """, (bill_id, customer_id, billing_month, base_charge, tax_amount, amount, due_date, now_str))

    cursor.execute("""
    INSERT INTO payment_master
    (payment_id, bill_id, customer_id, amount, payment_mode, transaction_id, payment_status, payment_date)
    VALUES (?, ?, ?, ?, ?, ?, 'Success', ?)
    """, (payment_id, bill_id, customer_id, amount, payment_mode, txn_id, now_str))

    cursor.execute("""
    UPDATE customer_master
    SET active_plan_id = ?, plan_subscribed_date = ?, last_updated = ?
    WHERE customer_id = ?
    """, (target_plan["plan_id"], now_str, now_str, customer_id))

    return bill_id, payment_id, txn_id, now_str

@router.post("/checkout")
def checkout_and_subscribe_plan(req: PlanCheckoutRequest, current_user: dict = Depends(get_current_user_from_token)):
    if req.simulate_failure:
        raise HTTPException(status_code=400, detail="Payment gateway failure: Transaction declined by issuing bank")
    
    with get_db() as conn:
        cursor = conn.cursor()
        target_plan, is_switching, prev_plan_name, base_charge, tax_amount, total_payable = validate_plan_checkout(
            cursor, req.customer_id, req.plan_id, bool(req.forfeit_existing_plan)
        )
        
        # Accept either base price or base+GST with slight tolerance
        if abs(req.amount - total_payable) > 1.0 and abs(req.amount - base_charge) > 1.0:
            raise HTTPException(status_code=400, detail=f"Amount mismatch: Expected ₹{total_payable:.2f} (Plan ₹{base_charge:.2f} + 18% GST ₹{tax_amount:.2f}), received ₹{req.amount:.2f}")

        bill_id, payment_id, transaction_id, now_str = finalize_plan_checkout(
            cursor, req.customer_id, target_plan, req.amount, base_charge, tax_amount, req.payment_mode
        )

    # Send Notification (D8)
    msg = (
        f"Payment of ₹{req.amount:.2f} verified via {req.payment_mode}. Plan changed from '{prev_plan_name}' to '{target_plan['plan_name']}'. Valid for {target_plan['validity_days']} days. Transaction ID: {transaction_id}"
        if is_switching
        else f"Payment of ₹{req.amount:.2f} verified via {req.payment_mode}. You have subscribed to '{target_plan['plan_name']}' for {target_plan['validity_days']} days. Transaction ID: {transaction_id}"
    )
    dispatch_notification(
        customer_id=req.customer_id,
        alert_type="Subscription Change",
        message_text=msg
    )

    return {
        "message": "Plan activated successfully with payment verified via Payment Gateway",
        "plan_id": req.plan_id,
        "plan_name": target_plan["plan_name"],
        "validity_days": target_plan["validity_days"],
        "amount": req.amount,
        "payment_mode": req.payment_mode,
        "transaction_id": transaction_id,
        "payment_id": payment_id,
        "bill_id": bill_id,
        "billing_month": billing_month,
        "payment_date": now_str,
        "is_switching": is_switching,
        "status": "Active"
    }

@router.post("/subscribe")
def subscribe_to_plan(req: PlanSubscribeRequest, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Verify customer account status
        cursor.execute("SELECT account_status, active_plan_id FROM customer_master WHERE customer_id = ?", (req.customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        
        if cust["account_status"] != "Active":
            raise HTTPException(status_code=400, detail="Account not active")
        
        if cust["active_plan_id"]:
            raise HTTPException(status_code=400, detail="Customer already has an active plan. Use change or deactivate plan instead.")
        
        # Check plan
        cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (req.plan_id,))
        plan = cursor.fetchone()
        if not plan or plan["plan_status"] != "Active":
            raise HTTPException(status_code=400, detail="Plan inactive or not found")
        
        start_date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cursor.execute("""
        UPDATE customer_master
        SET active_plan_id = ?, plan_subscribed_date = ?, last_updated = ?
        WHERE customer_id = ?
        """, (req.plan_id, start_date, start_date, req.customer_id))

    dispatch_notification(
        customer_id=req.customer_id,
        alert_type="Subscription Change",
        message_text=f"You have successfully subscribed to plan '{plan['plan_name']}'. Validity: {plan['validity_days']} days."
    )

    return {
        "message": "Subscription confirmed",
        "plan_id": req.plan_id,
        "plan_name": plan["plan_name"],
        "start_date": start_date,
        "status": "Active"
    }

@router.post("/change")
def change_or_deactivate_plan(req: PlanChangeRequest, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT account_status, active_plan_id, plan_subscribed_date FROM customer_master WHERE customer_id = ?", (req.customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        
        if not cust["active_plan_id"]:
            raise HTTPException(status_code=400, detail="No active plan found to change or deactivate")
        
        # Check unpaid bills pending
        cursor.execute("""
        SELECT COUNT(*) as unpaid_count FROM bill_master 
        WHERE customer_id = ? AND payment_status = 'Unpaid'
        """, (req.customer_id,))
        unpaid = cursor.fetchone()["unpaid_count"]
        if unpaid > 0:
            raise HTTPException(status_code=400, detail=f"Unpaid bill pending: You have {unpaid} unpaid bill(s). Please clear pending dues before changing or deactivating your plan.")
        
        effective_date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        if req.deactivate:
            cursor.execute("""
            UPDATE customer_master 
            SET active_plan_id = NULL, plan_subscribed_date = NULL, last_updated = ?
            WHERE customer_id = ?
            """, (effective_date, req.customer_id))
            deactivated = True
        else:
            deactivated = False
            if not req.new_plan_id:
                raise HTTPException(status_code=400, detail="New plan ID required for plan change")
                
            if req.new_plan_id == cust["active_plan_id"]:
                raise HTTPException(status_code=400, detail="New plan cannot be the same as current plan")
            
            cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (req.new_plan_id,))
            new_plan = cursor.fetchone()
            if not new_plan or new_plan["plan_status"] != "Active":
                raise HTTPException(status_code=400, detail="New plan is inactive or not found")
            
            # Check remaining validity days on current plan
            cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (cust["active_plan_id"],))
            curr_plan = cursor.fetchone()
            if curr_plan and cust["plan_subscribed_date"] and not req.forfeit_existing_plan:
                try:
                    sub_dt = datetime.strptime(cust["plan_subscribed_date"], "%Y-%m-%d %H:%M:%S")
                    elapsed = (datetime.now() - sub_dt).days
                    remaining = max(0, curr_plan["validity_days"] - elapsed)
                    if remaining > 0:
                        raise HTTPException(
                            status_code=400,
                            detail=f"Active plan in progress: You have {remaining} day(s) remaining on '{curr_plan['plan_name']}'. Mid-cycle plan switching requires payment gateway checkout and confirming forfeiture."
                        )
                except HTTPException:
                    raise
                except Exception:
                    pass
            
            cursor.execute("""
            UPDATE customer_master 
            SET active_plan_id = ?, plan_subscribed_date = ?, last_updated = ?
            WHERE customer_id = ?
            """, (req.new_plan_id, effective_date, effective_date, req.customer_id))

    if deactivated:
        dispatch_notification(
            customer_id=req.customer_id,
            alert_type="Subscription Change",
            message_text="Your service plan has been deactivated as requested."
        )
        return {
            "message": "Plan deactivated successfully",
            "effective_date": effective_date,
            "status": "Inactive"
        }

    dispatch_notification(
        customer_id=req.customer_id,
        alert_type="Subscription Change",
        message_text=f"Your plan has been changed to '{new_plan['plan_name']}'. Effective immediately."
    )

    return {
        "message": "Plan changed successfully",
        "new_plan_id": req.new_plan_id,
        "plan_name": new_plan["plan_name"],
        "effective_date": effective_date,
        "status": "Active"
    }
