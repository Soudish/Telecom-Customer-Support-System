import uuid
import random
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException, status, Depends, Header
from database import get_db
from models import (
    UserRegisterRequest, UserLoginRequest, PasswordResetRequest, PasswordResetConfirm
)
from auth import (
    hash_password, verify_password, create_session, get_current_user_from_token, end_session
)
from notifications import dispatch_notification

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

@router.post("/register")
def register(req: UserRegisterRequest):
    if req.password != req.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match")
    
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Weak password: Minimum 6 characters required")
    
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Check duplicate email or phone
        cursor.execute("SELECT customer_id FROM customer_master WHERE email = ?", (req.email,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Email already registered")
        
        cursor.execute("SELECT customer_id FROM customer_master WHERE phone_no = ?", (req.phone_no,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Mobile number already registered")

        if req.role == "Support Agent":
            cursor.execute("SELECT agent_id FROM agent_master WHERE email = ?", (req.email,))
            if cursor.fetchone():
                raise HTTPException(status_code=400, detail="Email already registered for another agent")

        id_prefix = {
            "Customer": "CUST",
            "Support Agent": "AGT",
            "Administrator": "ADMIN",
        }[req.role]
        customer_id = f"{id_prefix}-{uuid.uuid4().hex[:6].upper()}"
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        password_hash = hash_password(req.password)
        
        cursor.execute("""
        INSERT INTO customer_master 
        (customer_id, name, phone_no, email, address, password_hash, role, notification_preference, account_status, failed_login_count, last_updated)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active', 0, ?)
        """, (customer_id, req.name, req.phone_no, req.email, req.address, password_hash, req.role, req.notification_preference, now_str))

        if req.role == "Support Agent":
            cursor.execute("""
            INSERT INTO agent_master
            (agent_id, name, department, skill_area, phone_no, email, shift, availability_status, open_ticket_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Available', 0)
            """, (
                customer_id,
                req.name,
                req.department or "General Helpdesk",
                req.skill_area or "Other",
                req.phone_no,
                req.email,
                req.shift or "Morning",
            ))

    # Send verification code / welcome notification (Output: Account created, verification code sent, ID generated)
    verification_code = str(random.randint(100000, 999999))
    dispatch_notification(
        customer_id=customer_id,
        alert_type="Registration",
        message_text=f"Welcome to Telecom Services! Your {req.role} ID is {customer_id}. Verification Code: {verification_code}"
    )

    return {
        "message": "Account created successfully. Verification code sent.",
        "customer_id": customer_id,
        "verification_code": verification_code,
        "name": req.name,
        "email": req.email,
        "role": req.role
    }

@router.post("/login")
def login(req: UserLoginRequest):
    with get_db() as conn:
        cursor = conn.cursor()
        # Find by email or phone_no
        cursor.execute("""
        SELECT * FROM customer_master WHERE email = ? OR phone_no = ?
        """, (req.user_id, req.user_id))
        user = cursor.fetchone()
        
        if not user:
            raise HTTPException(status_code=404, detail="User ID not found")
        
        # Check if account is locked
        if user["account_status"] == "Locked":
            raise HTTPException(
                status_code=403, 
                detail="Account is locked after 5 failed login attempts. Please reset your password."
            )
        
        if user["account_status"] == "Inactive":
            raise HTTPException(status_code=403, detail="Account is inactive. Contact support.")
        
        # Verify password
        if not verify_password(req.password, user["password_hash"]):
            new_failed = user["failed_login_count"] + 1
            if new_failed >= 5:
                cursor.execute("""
                UPDATE customer_master 
                SET failed_login_count = ?, account_status = 'Locked', last_updated = ?
                WHERE customer_id = ?
                """, (new_failed, datetime.now().strftime("%Y-%m-%d %H:%M:%S"), user["customer_id"]))
                conn.commit()
                raise HTTPException(
                    status_code=403,
                    detail="Account is locked after 5 failed login attempts. Please reset your password."
                )
            else:
                cursor.execute("""
                UPDATE customer_master 
                SET failed_login_count = ?, last_updated = ?
                WHERE customer_id = ?
                """, (new_failed, datetime.now().strftime("%Y-%m-%d %H:%M:%S"), user["customer_id"]))
                conn.commit()
                remaining = 5 - new_failed
                raise HTTPException(
                    status_code=401,
                    detail=f"Incorrect password. {remaining} attempt(s) remaining before account lockout."
                )
        
        # Successful login: reset failed login count
        cursor.execute("""
        UPDATE customer_master 
        SET failed_login_count = 0, last_updated = ?
        WHERE customer_id = ?
        """, (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), user["customer_id"]))

        user_data = {
            "customer_id": user["customer_id"],
            "name": user["name"],
            "email": user["email"],
            "phone_no": user["phone_no"],
            "role": user["role"],
            "account_status": user["account_status"],
            "active_plan_id": user["active_plan_id"],
            "notification_preference": user["notification_preference"]
        }
        
        token = create_session(user_data)
        return {
            "message": "Login successful",
            "token": token,
            "user": user_data
        }

@router.post("/password-reset-request")
def password_reset_request(req: PasswordResetRequest):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT customer_id, email, phone_no FROM customer_master 
        WHERE email = ? OR phone_no = ?
        """, (req.identifier, req.identifier))
        user = cursor.fetchone()
        
        if not user:
            raise HTTPException(status_code=404, detail="Unregistered mobile number or email")
        
        otp = str(random.randint(100000, 999999))
        expires_at = (datetime.now() + timedelta(minutes=10)).strftime("%Y-%m-%d %H:%M:%S")
        
        cursor.execute("""
        INSERT OR REPLACE INTO password_resets (identifier, otp, expires_at)
        VALUES (?, ?, ?)
        """, (req.identifier, otp, expires_at))

    # Alert the customer
    dispatch_notification(
        customer_id=user["customer_id"],
        alert_type="Password Reset",
        message_text=f"Your OTP for password reset is {otp}. Valid for 10 minutes."
    )

    return {
        "message": "OTP sent successfully to your registered contact",
        "otp_demo_helper": otp, # Shown for convenience during review
        "identifier": req.identifier
    }

@router.post("/password-reset-confirm")
def password_reset_confirm(req: PasswordResetConfirm):
    if len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")
    
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Verify OTP
        cursor.execute("""
        SELECT * FROM password_resets WHERE identifier = ?
        """, (req.identifier,))
        record = cursor.fetchone()
        
        if not record or record["otp"] != req.otp:
            raise HTTPException(status_code=400, detail="Invalid OTP")
        
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        if record["expires_at"] < now_str:
            raise HTTPException(status_code=400, detail="Expired OTP")
        
        # Fetch current user
        cursor.execute("""
        SELECT * FROM customer_master WHERE email = ? OR phone_no = ?
        """, (req.identifier, req.identifier))
        user = cursor.fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Check if new password is same as old
        if verify_password(req.new_password, user["password_hash"]):
            raise HTTPException(status_code=400, detail="New password cannot be the same as the old password")
        
        new_hash = hash_password(req.new_password)
        cursor.execute("""
        UPDATE customer_master 
        SET password_hash = ?, failed_login_count = 0, account_status = 'Active', last_updated = ?
        WHERE customer_id = ?
        """, (new_hash, now_str, user["customer_id"]))
        
        cursor.execute("DELETE FROM password_resets WHERE identifier = ?", (req.identifier,))

    dispatch_notification(
        customer_id=user["customer_id"],
        alert_type="Password Reset",
        message_text="Your password has been changed successfully. You may now log in."
    )

    return {"message": "Password changed successfully. You can now login with your new password."}

@router.post("/logout")
def logout(authorization: str = Header(None)):
    return end_session(authorization)

@router.get("/me")
def get_current_user(current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT c.*, p.plan_name, p.data_limit_gb, p.call_minutes, p.sms_limit, p.monthly_charge 
        FROM customer_master c
        LEFT JOIN service_plan_master p ON c.active_plan_id = p.plan_id
        WHERE c.customer_id = ?
        """, (current_user["customer_id"],))
        user = cursor.fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User record not found")
        
        return dict(user)
