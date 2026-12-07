from pydantic import BaseModel, Field, EmailStr
from typing import Optional, List, Literal

# --- Auth Models ---
class UserRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2)
    phone_no: str = Field(..., min_length=10, max_length=15)
    email: str = Field(..., min_length=5)
    password: str = Field(..., min_length=6)
    confirm_password: str
    role: Literal["Customer", "Support Agent", "Administrator"] = "Customer"
    address: Optional[str] = "123 Telecom Street, Metro City"
    notification_preference: Optional[Literal["Both", "Email", "SMS"]] = "Both"
    department: Optional[str] = "General Helpdesk"
    skill_area: Optional[Literal["Billing", "Network", "Plan", "Device", "Other"]] = "Other"
    shift: Optional[Literal["Morning", "Evening", "Night"]] = "Morning"

class UserLoginRequest(BaseModel):
    user_id: str = Field(..., description="Mobile number or email")
    password: str

class PasswordResetRequest(BaseModel):
    identifier: str = Field(..., description="Registered mobile number or email")

class PasswordResetConfirm(BaseModel):
    identifier: str
    otp: str
    new_password: str = Field(..., min_length=6)

# --- Service Plan Models ---
class PlanCreateRequest(BaseModel):
    plan_name: str = Field(..., min_length=2)
    monthly_charge: float = Field(..., ge=0)
    data_limit_gb: float = Field(..., ge=0)
    call_minutes: int = Field(..., ge=0)
    sms_limit: int = Field(..., ge=0)
    validity_days: int = Field(..., gt=0)
    plan_status: Optional[Literal["Active", "Inactive"]] = "Active"

class PlanUpdateRequest(BaseModel):
    plan_name: Optional[str] = None
    monthly_charge: Optional[float] = None
    data_limit_gb: Optional[float] = None
    call_minutes: Optional[int] = None
    sms_limit: Optional[int] = None
    validity_days: Optional[int] = None
    plan_status: Optional[Literal["Active", "Inactive"]] = None

class PlanSubscribeRequest(BaseModel):
    customer_id: str
    plan_id: str

class PlanChangeRequest(BaseModel):
    customer_id: str
    new_plan_id: Optional[str] = None
    deactivate: Optional[bool] = False
    forfeit_existing_plan: Optional[bool] = False

class PlanCheckoutRequest(BaseModel):
    customer_id: str
    plan_id: str
    payment_mode: Literal["UPI", "Card", "Net Banking"]
    amount: float
    upi_id: Optional[str] = None
    card_number: Optional[str] = None
    card_expiry: Optional[str] = None
    card_cvv: Optional[str] = None
    bank_name: Optional[str] = None
    simulate_failure: Optional[bool] = False
    forfeit_existing_plan: Optional[bool] = True

# --- Billing & Payment Models ---
class BillGenerateRequest(BaseModel):
    customer_id: str
    billing_month: str # YYYY-MM
    excess_data_mb: Optional[float] = 0.0
    excess_minutes: Optional[int] = 0
    excess_sms: Optional[int] = 0

class PaymentRequest(BaseModel):
    customer_id: str
    bill_id: str
    amount: float
    payment_mode: Literal["UPI", "Card", "Net Banking"]
    # Specific payment details for realism
    upi_id: Optional[str] = None
    card_number: Optional[str] = None
    card_expiry: Optional[str] = None
    card_cvv: Optional[str] = None
    bank_name: Optional[str] = None
    simulate_failure: Optional[bool] = False

class RazorpayCreateOrderRequest(BaseModel):
    payment_type: Literal["bill", "plan"]
    customer_id: str
    bill_id: Optional[str] = None
    plan_id: Optional[str] = None
    forfeit_existing_plan: Optional[bool] = True

class RazorpayVerifyRequest(BaseModel):
    payment_type: Literal["bill", "plan"]
    customer_id: str
    bill_id: Optional[str] = None
    plan_id: Optional[str] = None
    forfeit_existing_plan: Optional[bool] = True
    payment_mode: Literal["UPI", "Card", "Net Banking", "Razorpay"] = "Razorpay"
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: Optional[str] = None
    simulate_failure: Optional[bool] = False

# --- Support Ticket Models ---
class TicketCreateRequest(BaseModel):
    customer_id: str
    category: Literal["Billing", "Network", "Plan", "Device", "Other"]
    subject: str = Field(..., min_length=3)
    description: str = Field(..., min_length=5)

class TicketUpdateRequest(BaseModel):
    ticket_id: str
    agent_id: str
    new_status: Literal["Open", "In Progress", "Resolved", "Closed"]
    resolution_notes: str = Field(..., min_length=3)

class TicketEscalateRequest(BaseModel):
    customer_id: str
    followup_note: str = Field(..., min_length=3)

# --- Usage Models ---
class UsageImportRequest(BaseModel):
    customer_id: str
    plan_id: Optional[str] = None
    date: str # YYYY-MM-DD
    data_mb: float = Field(..., ge=0)
    call_minutes: int = Field(..., ge=0)
    sms_count: int = Field(..., ge=0)

# --- Agent Management Models ---
class AgentCreateRequest(BaseModel):
    name: str = Field(..., min_length=2)
    department: str
    skill_area: Literal["Billing", "Network", "Plan", "Device", "Other"]
    phone_no: str
    email: str
    shift: Literal["Morning", "Evening", "Night"]
    availability_status: Optional[Literal["Available", "Busy", "Offline"]] = "Available"

class AgentUpdateRequest(BaseModel):
    name: Optional[str] = None
    department: Optional[str] = None
    skill_area: Optional[Literal["Billing", "Network", "Plan", "Device", "Other"]] = None
    phone_no: Optional[str] = None
    email: Optional[str] = None
    shift: Optional[Literal["Morning", "Evening", "Night"]] = None
    availability_status: Optional[Literal["Available", "Busy", "Offline"]] = None
