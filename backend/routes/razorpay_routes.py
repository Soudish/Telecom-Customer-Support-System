import hashlib
import hmac
import os
import uuid
from pathlib import Path
from typing import Dict, Optional, Tuple
import httpx
from fastapi import APIRouter, Depends, HTTPException
from auth import get_current_user_from_token
from database import get_db
from models import (
    RazorpayCreateOrderRequest,
    RazorpayVerifyRequest,
)
from notifications import dispatch_notification
from routes.billing_routes import compute_bill_payable, finalize_bill_payment
from routes.plan_routes import finalize_plan_checkout, validate_plan_checkout

router = APIRouter(prefix="/api/payments/razorpay", tags=["Razorpay Test Gateway"])

# Configure Razorpay Test Mode keys here (or via backend/.env or environment variables)
RAZORPAY_KEY_ID = ""       # e.g. "rzp_test_xxxxxxxxxxxx"
RAZORPAY_KEY_SECRET = ""   # e.g. "your_razorpay_test_secret"

# In-memory order registry to prevent client-side amount/mode tampering
_RAZORPAY_ORDERS: Dict[str, dict] = {}


def _read_backend_env() -> Dict[str, str]:
    env_path = Path(__file__).resolve().parent.parent / ".env"
    values: Dict[str, str] = {}
    if not env_path.exists():
        return values
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


def get_razorpay_keys() -> Tuple[Optional[str], Optional[str]]:
    env_vals = _read_backend_env()
    key_id = (
        os.getenv("RAZORPAY_KEY_ID")
        or env_vals.get("RAZORPAY_KEY_ID")
        or RAZORPAY_KEY_ID
        or ""
    ).strip() or None
    key_secret = (
        os.getenv("RAZORPAY_KEY_SECRET")
        or env_vals.get("RAZORPAY_KEY_SECRET")
        or RAZORPAY_KEY_SECRET
        or ""
    ).strip() or None
    return key_id, key_secret


def verify_razorpay_signature(order_id: str, payment_id: str, signature: str, key_secret: str) -> bool:
    payload = f"{order_id}|{payment_id}".encode("utf-8")
    expected = hmac.new(key_secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@router.get("/config")
def get_razorpay_config(current_user: dict = Depends(get_current_user_from_token)):
    key_id, key_secret = get_razorpay_keys()
    configured = bool(key_id and key_secret)
    return {
        "configured": configured,
        "mode": "razorpay" if configured else "sandbox",
    }


@router.post("/create-order")
def create_razorpay_order(req: RazorpayCreateOrderRequest, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT customer_id, name, email, phone_no FROM customer_master WHERE customer_id = ?",
            (req.customer_id,),
        )
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")

        if req.payment_type == "bill":
            if not req.bill_id:
                raise HTTPException(status_code=400, detail="bill_id is required for bill payment")
            bill, late_fee, expected_amount = compute_bill_payable(cursor, req.bill_id)
            amount = expected_amount
            receipt_ref = req.bill_id
            description = f"Bill Payment ({bill['billing_month']})"
            order_meta = {
                "payment_type": "bill",
                "customer_id": req.customer_id,
                "bill_id": req.bill_id,
                "late_fee": late_fee,
                "amount": amount,
            }
        else:
            if not req.plan_id:
                raise HTTPException(status_code=400, detail="plan_id is required for plan checkout")
            target_plan, is_switching, prev_plan_name, base_charge, tax_amount, total_payable = validate_plan_checkout(
                cursor, req.customer_id, req.plan_id, bool(req.forfeit_existing_plan)
            )
            amount = total_payable
            receipt_ref = f"PLN-{req.plan_id}"
            description = f"Plan Subscription: {target_plan['plan_name']}"
            order_meta = {
                "payment_type": "plan",
                "customer_id": req.customer_id,
                "plan_id": req.plan_id,
                "forfeit_existing_plan": bool(req.forfeit_existing_plan),
                "amount": amount,
            }

    amount_paise = int(round(amount * 100))
    key_id, key_secret = get_razorpay_keys()

    if key_id and key_secret:
        try:
            resp = httpx.post(
                "https://api.razorpay.com/v1/orders",
                auth=(key_id, key_secret),
                json={
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": receipt_ref[:40],
                    "notes": {
                        "customer_id": req.customer_id,
                        "payment_type": req.payment_type,
                    },
                },
                timeout=15.0,
            )
        except httpx.RequestError as exc:
            raise HTTPException(status_code=502, detail=f"Unable to reach Razorpay API: {exc}")

        if resp.status_code not in (200, 201):
            err_detail = resp.text
            try:
                err_json = resp.json()
                err_detail = err_json.get("error", {}).get("description") or err_detail
            except Exception:
                pass
            raise HTTPException(status_code=400, detail=f"Razorpay order creation failed: {err_detail}")

        rzp_order = resp.json()
        order_id = rzp_order["id"]
        mode = "razorpay"
        effective_key_id = key_id
    else:
        order_id = f"order_test_{uuid.uuid4().hex[:14]}"
        mode = "sandbox"
        effective_key_id = "rzp_test_sandbox"

    _RAZORPAY_ORDERS[order_id] = {
        **order_meta,
        "amount_paise": amount_paise,
        "mode": mode,
    }

    return {
        "mode": mode,
        "key_id": effective_key_id,
        "order_id": order_id,
        "amount": amount,
        "amount_paise": amount_paise,
        "currency": "INR",
        "description": description,
        "customer": {
            "name": cust["name"],
            "email": cust["email"],
            "contact": cust["phone_no"],
        },
    }


@router.post("/verify")
def verify_razorpay_payment(req: RazorpayVerifyRequest, current_user: dict = Depends(get_current_user_from_token)):
    if req.simulate_failure:
        raise HTTPException(status_code=400, detail="Razorpay test failure: Payment declined by issuing bank")

    order = _RAZORPAY_ORDERS.get(req.razorpay_order_id)
    if not order:
        raise HTTPException(status_code=400, detail="Invalid or expired Razorpay order ID")

    if order["customer_id"] != req.customer_id or order["payment_type"] != req.payment_type:
        raise HTTPException(status_code=400, detail="Order metadata mismatch")

    if order["mode"] == "razorpay":
        _, key_secret = get_razorpay_keys()
        if not key_secret or not req.razorpay_signature:
            raise HTTPException(status_code=400, detail="Missing Razorpay payment signature")
        if not verify_razorpay_signature(req.razorpay_order_id, req.razorpay_payment_id, req.razorpay_signature, key_secret):
            raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature")

    amount = order["amount"]

    if req.payment_type == "bill":
        bill_id = order["bill_id"]
        with get_db() as conn:
            cursor = conn.cursor()
            _, late_fee, _ = compute_bill_payable(cursor, bill_id)
            payment_id, transaction_id, payment_date = finalize_bill_payment(
                cursor,
                bill_id,
                req.customer_id,
                amount,
                late_fee,
                req.payment_mode,
                transaction_id=req.razorpay_payment_id,
            )

        _RAZORPAY_ORDERS.pop(req.razorpay_order_id, None)
        dispatch_notification(
            customer_id=req.customer_id,
            alert_type="Bill Payment",
            message_text=f"Razorpay payment of ₹{amount:.2f} for bill {bill_id} succeeded via {req.payment_mode}. Payment ID: {transaction_id}",
        )

        return {
            "message": "Razorpay payment verified and bill paid",
            "payment_type": "bill",
            "bill_status": "Paid",
            "payment_id": payment_id,
            "transaction_id": transaction_id,
            "razorpay_order_id": req.razorpay_order_id,
            "razorpay_payment_id": req.razorpay_payment_id,
            "amount": amount,
            "payment_mode": req.payment_mode,
            "payment_date": payment_date,
        }

    plan_id = order["plan_id"]
    with get_db() as conn:
        cursor = conn.cursor()
        target_plan, is_switching, prev_plan_name, base_charge, tax_amount, _ = validate_plan_checkout(
            cursor, req.customer_id, plan_id, bool(order.get("forfeit_existing_plan", True))
        )
        bill_id, payment_id, transaction_id, now_str = finalize_plan_checkout(
            cursor,
            req.customer_id,
            target_plan,
            amount,
            base_charge,
            tax_amount,
            req.payment_mode,
            transaction_id=req.razorpay_payment_id,
        )

    _RAZORPAY_ORDERS.pop(req.razorpay_order_id, None)
    msg = (
        f"Razorpay payment of ₹{amount:.2f} verified via {req.payment_mode}. Plan changed from '{prev_plan_name}' to '{target_plan['plan_name']}'. Valid for {target_plan['validity_days']} days. Payment ID: {transaction_id}"
        if is_switching
        else f"Razorpay payment of ₹{amount:.2f} verified via {req.payment_mode}. You have subscribed to '{target_plan['plan_name']}' for {target_plan['validity_days']} days. Payment ID: {transaction_id}"
    )
    dispatch_notification(
        customer_id=req.customer_id,
        alert_type="Subscription Change",
        message_text=msg,
    )

    return {
        "message": "Razorpay payment verified and plan activated",
        "payment_type": "plan",
        "plan_id": plan_id,
        "plan_name": target_plan["plan_name"],
        "validity_days": target_plan["validity_days"],
        "amount": amount,
        "payment_mode": req.payment_mode,
        "transaction_id": transaction_id,
        "razorpay_order_id": req.razorpay_order_id,
        "razorpay_payment_id": req.razorpay_payment_id,
        "payment_id": payment_id,
        "bill_id": bill_id,
        "payment_date": now_str,
        "status": "Active",
    }
