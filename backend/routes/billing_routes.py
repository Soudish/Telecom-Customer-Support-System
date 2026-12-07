import uuid
import random
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from database import get_db
from models import BillGenerateRequest, PaymentRequest
from auth import get_current_user_from_token
from notifications import dispatch_notification

router = APIRouter(prefix="/api/billing", tags=["Billing and Payment"])

@router.post("/generate")
def generate_bill(req: BillGenerateRequest, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. Verify customer and active plan
        cursor.execute("SELECT * FROM customer_master WHERE customer_id = ?", (req.customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        
        if not cust["active_plan_id"]:
            raise HTTPException(status_code=400, detail="No active subscription: Cannot generate bill for customer without an active plan")
        
        # 2. Check if bill already generated for month
        cursor.execute("""
        SELECT bill_id FROM bill_master WHERE customer_id = ? AND billing_month = ?
        """, (req.customer_id, req.billing_month))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail=f"Bill already generated for the month {req.billing_month}")
        
        # 3. Get plan charge
        cursor.execute("SELECT * FROM service_plan_master WHERE plan_id = ?", (cust["active_plan_id"],))
        plan = cursor.fetchone()
        if not plan:
            raise HTTPException(status_code=400, detail="Subscribed plan details missing")
        
        plan_charge = plan["monthly_charge"]
        
        # 4. Calculate excess charge from usage records for the billing month or request
        cursor.execute("""
        SELECT SUM(excess_data_mb) as total_excess_data, 
               SUM(excess_minutes) as total_excess_calls, 
               SUM(excess_sms) as total_excess_sms
        FROM usage_record
        WHERE customer_id = ? AND usage_date LIKE ?
        """, (req.customer_id, f"{req.billing_month}%"))
        usage_agg = cursor.fetchone()
        
        excess_data = (usage_agg["total_excess_data"] or 0) + (req.excess_data_mb or 0)
        excess_calls = (usage_agg["total_excess_calls"] or 0) + (req.excess_minutes or 0)
        excess_sms = (usage_agg["total_excess_sms"] or 0) + (req.excess_sms or 0)
        
        # Excess pricing formula:
        # Data: ₹0.05 per MB (₹50/GB)
        # Calls: ₹1.00 per excess minute
        # SMS: ₹1.00 per excess SMS
        data_excess_cost = round(excess_data * 0.05, 2)
        call_excess_cost = round(excess_calls * 1.0, 2)
        sms_excess_cost = round(excess_sms * 1.0, 2)
        excess_charge = round(data_excess_cost + call_excess_cost + sms_excess_cost, 2)
        
        subtotal = plan_charge + excess_charge
        tax_amount = round(subtotal * 0.18, 2) # 18% GST / telecom tax
        total_amount = round(subtotal + tax_amount, 2)
        
        bill_id = f"BILL-{uuid.uuid4().hex[:6].upper()}"
        # Due date: 15 days from now
        due_date = (datetime.now() + timedelta(days=15)).strftime("%Y-%m-%d")
        
        cursor.execute("""
        INSERT INTO bill_master
        (bill_id, customer_id, billing_month, plan_charge, excess_charge, tax_amount, late_fee, total_amount, due_date, payment_status)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'Unpaid')
        """, (bill_id, req.customer_id, req.billing_month, plan_charge, excess_charge, tax_amount, total_amount, due_date))

    # Send alert for bill generation (Section 6.3)
    dispatch_notification(
        customer_id=req.customer_id,
        alert_type="Bill Generation",
        message_text=f"Your bill for {req.billing_month} of amount ₹{total_amount:.2f} has been generated. Due date: {due_date}. Bill ID: {bill_id}"
    )

    return {
        "message": "Bill generated successfully",
        "bill_id": bill_id,
        "customer_id": req.customer_id,
        "billing_month": req.billing_month,
        "plan_charge": plan_charge,
        "excess_charge": excess_charge,
        "tax_amount": tax_amount,
        "total_amount": total_amount,
        "due_date": due_date,
        "payment_status": "Unpaid"
    }

@router.get("/customer/{customer_id}")
def view_customer_bills(customer_id: str, billing_month: Optional[str] = None, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        
        query = "SELECT * FROM bill_master WHERE customer_id = ?"
        params = [customer_id]
        if billing_month:
            # Validate format YYYY-MM
            if len(billing_month) != 7 or "-" not in billing_month:
                raise HTTPException(status_code=400, detail="Invalid month format. Expected YYYY-MM")
            query += " AND billing_month = ?"
            params.append(billing_month)
            
        query += " ORDER BY billing_month DESC"
        cursor.execute(query, params)
        bills = cursor.fetchall()
        
        today = datetime.now().strftime("%Y-%m-%d")
        result = []
        for b in bills:
            b_dict = dict(b)
            # Compute late fee dynamically if past due date and unpaid
            is_overdue = (b_dict["payment_status"] == "Unpaid" and today > b_dict["due_date"])
            calculated_late_fee = round(b_dict["total_amount"] * 0.05 + 50, 2) if is_overdue else b_dict["late_fee"]
            payable_amount = round(b_dict["total_amount"] + (calculated_late_fee if is_overdue else 0), 2)
            
            b_dict["is_overdue"] = is_overdue
            b_dict["calculated_late_fee"] = calculated_late_fee
            b_dict["payable_amount"] = payable_amount
            result.append(b_dict)
            
        return result

@router.get("/itemized/{bill_id}")
def get_itemized_bill(bill_id: str, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT b.*, c.name as customer_name, c.email, c.phone_no, c.address, p.plan_name, p.data_limit_gb, p.call_minutes, p.sms_limit
        FROM bill_master b
        JOIN customer_master c ON b.customer_id = c.customer_id
        LEFT JOIN service_plan_master p ON c.active_plan_id = p.plan_id
        WHERE b.bill_id = ?
        """, (bill_id,))
        bill = cursor.fetchone()
        if not bill:
            raise HTTPException(status_code=404, detail="Bill not found")
        
        b_dict = dict(bill)
        today = datetime.now().strftime("%Y-%m-%d")
        is_overdue = (b_dict["payment_status"] == "Unpaid" and today > b_dict["due_date"])
        calculated_late_fee = round(b_dict["total_amount"] * 0.05 + 50, 2) if is_overdue else b_dict["late_fee"]
        payable_amount = round(b_dict["total_amount"] + (calculated_late_fee if is_overdue else 0), 2)
        
        # Payment details if paid
        cursor.execute("SELECT * FROM payment_master WHERE bill_id = ? AND payment_status = 'Success'", (bill_id,))
        payment = cursor.fetchone()
        
        return {
            "bill": b_dict,
            "is_overdue": is_overdue,
            "late_fee": calculated_late_fee,
            "payable_amount": payable_amount,
            "payment_details": dict(payment) if payment else None
        }

def compute_bill_payable(cursor, bill_id: str):
    """Fetch an unpaid bill and calculate late fee and expected payable amount."""
    cursor.execute("SELECT * FROM bill_master WHERE bill_id = ?", (bill_id,))
    bill = cursor.fetchone()
    if not bill:
        raise HTTPException(status_code=404, detail="Invalid bill ID")
    if bill["payment_status"] == "Paid":
        raise HTTPException(status_code=400, detail="Bill already paid")

    today = datetime.now().strftime("%Y-%m-%d")
    is_overdue = today > bill["due_date"]
    late_fee = round(bill["total_amount"] * 0.05 + 50, 2) if is_overdue else 0.0
    expected_amount = round(bill["total_amount"] + late_fee, 2)
    return bill, late_fee, expected_amount

def finalize_bill_payment(
    cursor,
    bill_id: str,
    customer_id: str,
    amount: float,
    late_fee: float,
    payment_mode: str,
    transaction_id: Optional[str] = None,
):
    """Persist a successful bill payment and return receipt payload fields."""
    payment_id = f"PAY-{uuid.uuid4().hex[:8].upper()}"
    txn_id = transaction_id or f"TXN-{random.randint(10000000, 99999999)}"
    payment_date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    cursor.execute("""
    UPDATE bill_master
    SET payment_status = 'Paid', paid_date = ?, late_fee = ?, total_amount = ?
    WHERE bill_id = ?
    """, (payment_date, late_fee, amount, bill_id))

    cursor.execute("""
    INSERT INTO payment_master
    (payment_id, bill_id, customer_id, amount, payment_mode, transaction_id, payment_status, payment_date)
    VALUES (?, ?, ?, ?, ?, ?, 'Success', ?)
    """, (payment_id, bill_id, customer_id, amount, payment_mode, txn_id, payment_date))

    return payment_id, txn_id, payment_date

@router.post("/pay")
def pay_bill(req: PaymentRequest, current_user: dict = Depends(get_current_user_from_token)):
    if req.simulate_failure:
        raise HTTPException(status_code=400, detail="Payment gateway failure: Transaction declined by issuing bank")
    
    with get_db() as conn:
        cursor = conn.cursor()
        bill, late_fee, expected_amount = compute_bill_payable(cursor, req.bill_id)
        
        # Allow slight floating point tolerance (0.01)
        if abs(req.amount - expected_amount) > 0.5 and abs(req.amount - bill["total_amount"]) > 0.5:
            raise HTTPException(
                status_code=400, 
                detail=f"Amount mismatch: Expected ₹{expected_amount:.2f} (including late fee if applicable), received ₹{req.amount:.2f}"
            )
        
        payment_id, transaction_id, payment_date = finalize_bill_payment(
            cursor, req.bill_id, req.customer_id, req.amount, late_fee, req.payment_mode
        )

    # Send payment receipt notification
    dispatch_notification(
        customer_id=req.customer_id,
        alert_type="Bill Payment",
        message_text=f"Payment of ₹{req.amount:.2f} for bill {req.bill_id} received successfully via {req.payment_mode}. Transaction ID: {transaction_id}"
    )

    return {
        "message": "Payment successful",
        "bill_status": "Paid",
        "payment_id": payment_id,
        "transaction_id": transaction_id,
        "amount": req.amount,
        "payment_mode": req.payment_mode,
        "payment_date": payment_date,
        "receipt": {
            "bill_id": req.bill_id,
            "customer_id": req.customer_id,
            "late_fee_applied": late_fee,
            "status": "Paid"
        }
    }

@router.get("/payments/customer/{customer_id}")
def get_customer_payments(customer_id: str, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT p.*, b.billing_month 
        FROM payment_master p
        LEFT JOIN bill_master b ON p.bill_id = b.bill_id
        WHERE p.customer_id = ?
        ORDER BY p.payment_date DESC
        """, (customer_id,))
        return [dict(r) for r in cursor.fetchall()]
