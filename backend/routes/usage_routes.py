import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from database import get_db
from models import UsageImportRequest
from auth import get_current_user_from_token
from notifications import dispatch_notification

router = APIRouter(prefix="/api/usage", tags=["Usage Management"])

@router.get("/summary/{customer_id}")
def get_usage_summary(
    customer_id: str, 
    from_date: Optional[str] = Query(None), 
    to_date: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user_from_token)
):
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Check customer
        cursor.execute("""
        SELECT c.*, p.plan_name, p.data_limit_gb, p.call_minutes, p.sms_limit, p.validity_days
        FROM customer_master c
        LEFT JOIN service_plan_master p ON c.active_plan_id = p.plan_id
        WHERE c.customer_id = ?
        """, (customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        
        # Date range validation
        if from_date and to_date:
            if from_date > to_date:
                raise HTTPException(status_code=400, detail="Invalid date range: 'from_date' cannot be later than 'to_date'")
        
        query = "SELECT * FROM usage_record WHERE customer_id = ?"
        params = [customer_id]
        if from_date:
            query += " AND usage_date >= ?"
            params.append(from_date)
        if to_date:
            query += " AND usage_date <= ?"
            params.append(to_date)
        query += " ORDER BY usage_date DESC"
        
        cursor.execute(query, params)
        records = cursor.fetchall()
        
        total_data_mb = sum(r["data_mb"] for r in records)
        total_calls_min = sum(r["call_minutes"] for r in records)
        total_sms_count = sum(r["sms_count"] for r in records)
        total_excess_data_mb = sum(r["excess_data_mb"] for r in records)
        total_excess_calls = sum(r["excess_minutes"] for r in records)
        total_excess_sms = sum(r["excess_sms"] for r in records)
        
        plan_limit_mb = (cust["data_limit_gb"] or 0) * 1024
        plan_call_limit = cust["call_minutes"] or 0
        plan_sms_limit = cust["sms_limit"] or 0
        
        remaining_data_mb = max(0.0, round(plan_limit_mb - total_data_mb, 2))
        remaining_calls = max(0, plan_call_limit - total_calls_min)
        remaining_sms = max(0, plan_sms_limit - total_sms_count)
        
        data_percent = min(100.0, round((total_data_mb / plan_limit_mb * 100), 1)) if plan_limit_mb > 0 else 0
        call_percent = min(100.0, round((total_calls_min / plan_call_limit * 100), 1)) if plan_call_limit > 0 else 0
        sms_percent = min(100.0, round((total_sms_count / plan_sms_limit * 100), 1)) if plan_sms_limit > 0 else 0
        
        return {
            "customer_id": customer_id,
            "has_plan": bool(cust["active_plan_id"]),
            "plan_name": cust["plan_name"] or "No Active Plan",
            "date_range": {"from_date": from_date, "to_date": to_date},
            "records_count": len(records),
            "usage_totals": {
                "data_mb": round(total_data_mb, 2),
                "data_gb": round(total_data_mb / 1024, 2),
                "call_minutes": total_calls_min,
                "sms_count": total_sms_count,
                "excess_data_mb": round(total_excess_data_mb, 2),
                "excess_calls": total_excess_calls,
                "excess_sms": total_excess_sms
            },
            "plan_limits": {
                "data_limit_mb": plan_limit_mb,
                "data_limit_gb": cust["data_limit_gb"] or 0,
                "call_limit_minutes": plan_call_limit,
                "sms_limit": plan_sms_limit
            },
            "remaining_balance": {
                "data_mb": remaining_data_mb,
                "data_gb": round(remaining_data_mb / 1024, 2),
                "call_minutes": remaining_calls,
                "sms": remaining_sms
            },
            "percentage_used": {
                "data": data_percent,
                "calls": call_percent,
                "sms": sms_percent
            },
            "daily_records": [dict(r) for r in records]
        }

@router.post("/import")
def import_daily_usage(req: UsageImportRequest, current_user: dict = Depends(get_current_user_from_token)):
    if req.data_mb < 0 or req.call_minutes < 0 or req.sms_count < 0:
        raise HTTPException(status_code=400, detail="Invalid usage values: Usage metrics cannot be negative")
    
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Verify customer
        cursor.execute("SELECT * FROM customer_master WHERE customer_id = ?", (req.customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Unknown customer ID")
        
        plan_id = req.plan_id or cust["active_plan_id"]
        if not plan_id:
            raise HTTPException(status_code=400, detail="No active plan found for customer to evaluate usage limits")
        
        cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (plan_id,))
        plan = cursor.fetchone()
        if not plan:
            raise HTTPException(status_code=404, detail="Plan not found")
        
        # Calculate existing cumulative usage for the current cycle / month
        month_prefix = req.date[:7]
        cursor.execute("""
        SELECT SUM(data_mb) as total_data, SUM(call_minutes) as total_calls, SUM(sms_count) as total_sms
        FROM usage_record
        WHERE customer_id = ? AND usage_date LIKE ?
        """, (req.customer_id, f"{month_prefix}%"))
        prior = cursor.fetchone()
        
        prior_data = prior["total_data"] or 0.0
        prior_calls = prior["total_calls"] or 0
        prior_sms = prior["total_sms"] or 0
        
        data_limit_mb = plan["data_limit_gb"] * 1024
        call_limit = plan["call_minutes"]
        sms_limit = plan["sms_limit"]
        
        new_cumulative_data = prior_data + req.data_mb
        new_cumulative_calls = prior_calls + req.call_minutes
        new_cumulative_sms = prior_sms + req.sms_count
        
        excess_data_mb = max(0.0, round(new_cumulative_data - data_limit_mb, 2))
        excess_calls = max(0, new_cumulative_calls - call_limit)
        excess_sms = max(0, new_cumulative_sms - sms_limit)
        
        usage_id = f"USG-{uuid.uuid4().hex[:6].upper()}"
        cursor.execute("""
        INSERT INTO usage_record
        (usage_id, customer_id, plan_id, usage_date, data_mb, call_minutes, sms_count, excess_data_mb, excess_minutes, excess_sms)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (usage_id, req.customer_id, plan_id, req.date, req.data_mb, req.call_minutes, req.sms_count, excess_data_mb, excess_calls, excess_sms))

    # Threshold alerts: Check 80% and 100% threshold (Section 6.3)
    data_ratio = (new_cumulative_data / data_limit_mb) if data_limit_mb > 0 else 0
    if data_ratio >= 1.0:
        dispatch_notification(
            customer_id=req.customer_id,
            alert_type="Usage Limit (100%)",
            message_text=f"Alert: You have reached 100% of your plan data limit ({plan['data_limit_gb']} GB). Excess data will be charged at standard rates."
        )
    elif data_ratio >= 0.8:
        dispatch_notification(
            customer_id=req.customer_id,
            alert_type="Usage Limit (80%)",
            message_text=f"Notice: You have consumed 80% of your plan data limit. Remaining: {max(0.0, (data_limit_mb - new_cumulative_data)/1024):.2f} GB."
        )

    return {
        "message": "Usage record stored successfully with excess usage calculation",
        "usage_id": usage_id,
        "customer_id": req.customer_id,
        "plan_id": plan_id,
        "date": req.date,
        "data_mb": req.data_mb,
        "call_minutes": req.call_minutes,
        "sms_count": req.sms_count,
        "excess_data_mb": excess_data_mb,
        "excess_minutes": excess_calls,
        "excess_sms": excess_sms,
        "cumulative_data_percent": min(100.0, round(data_ratio * 100, 1))
    }
