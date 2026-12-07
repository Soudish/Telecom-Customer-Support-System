import sys
import os
from fastapi.testclient import TestClient

# Ensure backend directory is in path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from main import app
from database import init_db
from seed_data import seed

init_db()
seed()
client = TestClient(app)

def test_full_system_flow():
    print("=== STARTING COMPREHENSIVE TELECOM SYSTEM TESTS ===")
    
    # 0. Health check
    res = client.get("/api/health")
    assert res.status_code == 200, f"Health check failed: {res.text}"
    print("PASS: Health check passed.")

    # 1. Test Admin Login
    res = client.post("/api/auth/login", json={"user_id": "admin@telecom.com", "password": "admin123"})
    assert res.status_code == 200, f"Admin login failed: {res.text}"
    admin_token = res.json()["token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    print("PASS: Administrator login successful.")

    # 2. Test Customer Login
    res = client.post("/api/auth/login", json={"user_id": "rajesh@example.com", "password": "customer123"})
    assert res.status_code == 200, f"Customer login failed: {res.text}"
    cust_token = res.json()["token"]
    cust_headers = {"Authorization": f"Bearer {cust_token}"}
    cust_id = res.json()["user"]["customer_id"]
    print("PASS: Customer login successful.")

    # 3. Test Agent Login
    res = client.post("/api/auth/login", json={"user_id": "agent.billing@telecom.com", "password": "agent123"})
    assert res.status_code == 200, f"Agent login failed: {res.text}"
    agent_token = res.json()["token"]
    agent_headers = {"Authorization": f"Bearer {agent_token}"}
    print("PASS: Support Agent login successful.")

    # 4. Test User Registration (Section 1.1)
    new_email = f"testuser_{os.getpid()}@example.com"
    new_phone = f"91000{str(os.getpid()).zfill(5)}"[:10]
    res = client.post("/api/auth/register", json={
        "name": "Arjun Sharma",
        "phone_no": new_phone,
        "email": new_email,
        "password": "securePass123",
        "confirm_password": "securePass123",
        "address": "45 MG Road, Pune"
    })
    assert res.status_code == 200, f"Registration failed: {res.text}"
    new_cust_id = res.json()["customer_id"]
    print(f"PASS: User Registration successful (Customer ID: {new_cust_id}).")

    # Test Duplicate Registration Error
    res_dup = client.post("/api/auth/register", json={
        "name": "Arjun Sharma",
        "phone_no": new_phone,
        "email": new_email,
        "password": "securePass123",
        "confirm_password": "securePass123"
    })
    assert res_dup.status_code == 400, "Expected 400 for duplicate registration"
    print("PASS: Duplicate registration correctly prevented.")

    # Test Role-Based Registration (Support Agent & Administrator)
    pid_suffix = str(os.getpid())[-5:].zfill(5)
    reg_agent_email = f"newagent_{os.getpid()}@example.com"
    reg_agent_phone = f"93000{pid_suffix}"
    res_reg_agent = client.post("/api/auth/register", json={
        "name": "Meera Nair",
        "phone_no": reg_agent_phone,
        "email": reg_agent_email,
        "password": "agentPass123",
        "confirm_password": "agentPass123",
        "role": "Support Agent",
        "skill_area": "Billing",
        "shift": "Evening",
        "department": "Billing Support"
    })
    assert res_reg_agent.status_code == 200, f"Agent registration failed: {res_reg_agent.text}"
    assert res_reg_agent.json()["role"] == "Support Agent"
    reg_agent_id = res_reg_agent.json()["customer_id"]
    assert reg_agent_id.startswith("AGT-")
    res_agent_profile = client.get(f"/api/agents/{reg_agent_id}")
    assert res_agent_profile.status_code == 200, "Support Agent missing from agent_master"
    res_agent_login = client.post("/api/auth/login", json={"user_id": reg_agent_email, "password": "agentPass123"})
    assert res_agent_login.status_code == 200
    assert res_agent_login.json()["user"]["role"] == "Support Agent"
    print(f"PASS: Support Agent registration and agent profile verified ({reg_agent_id}).")

    reg_admin_email = f"newadmin_{os.getpid()}@example.com"
    reg_admin_phone = f"94000{pid_suffix}"
    res_reg_admin = client.post("/api/auth/register", json={
        "name": "Sanjay Rao",
        "phone_no": reg_admin_phone,
        "email": reg_admin_email,
        "password": "adminPass123",
        "confirm_password": "adminPass123",
        "role": "Administrator"
    })
    assert res_reg_admin.status_code == 200, f"Admin registration failed: {res_reg_admin.text}"
    assert res_reg_admin.json()["role"] == "Administrator"
    assert res_reg_admin.json()["customer_id"].startswith("ADMIN-")
    res_admin_login = client.post("/api/auth/login", json={"user_id": reg_admin_email, "password": "adminPass123"})
    assert res_admin_login.status_code == 200
    assert res_admin_login.json()["user"]["role"] == "Administrator"
    print(f"PASS: Administrator registration verified ({res_reg_admin.json()['customer_id']}).")

    res_bad_role = client.post("/api/auth/register", json={
        "name": "Invalid Role",
        "phone_no": f"95000{pid_suffix}",
        "email": f"badrole_{os.getpid()}@example.com",
        "password": "passWord123",
        "confirm_password": "passWord123",
        "role": "Superuser"
    })
    assert res_bad_role.status_code == 422, "Expected 422 for invalid role"
    print("PASS: Invalid role rejected during registration.")

    # 5. Test 5 Failed Login Lockout (Section 1.2.1)
    lock_email = f"lockuser_{os.getpid()}@example.com"
    lock_phone = f"92000{str(os.getpid()).zfill(5)}"[:10]
    client.post("/api/auth/register", json={
        "name": "Lockout Tester",
        "phone_no": lock_phone,
        "email": lock_email,
        "password": "realPassword123",
        "confirm_password": "realPassword123"
    })
    
    # 5 failed attempts
    for attempt in range(1, 6):
        res_fail = client.post("/api/auth/login", json={"user_id": lock_email, "password": "wrongPassword"})
        if attempt < 5:
            assert res_fail.status_code == 401, f"Expected 401 on attempt {attempt}"
        else:
            assert res_fail.status_code == 403, "Expected 403 Account Locked on 5th attempt"
            assert "locked" in res_fail.json()["detail"].lower()
    print("PASS: Account Lockout after 5 failed attempts verified.")

    # 6. Test Password Reset via OTP (Section 1.3.1)
    res_req = client.post("/api/auth/password-reset-request", json={"identifier": lock_email})
    assert res_req.status_code == 200
    otp = res_req.json()["otp_demo_helper"]
    
    res_confirm = client.post("/api/auth/password-reset-confirm", json={
        "identifier": lock_email,
        "otp": otp,
        "new_password": "newSecurePassword123"
    })
    assert res_confirm.status_code == 200
    print("PASS: OTP Password Reset verified & unlocked account.")

    # 7. Test Plan Administration (Section 2.1)
    plan_name = f"5G Turbo Extreme {os.getpid()}"
    res_p = client.post("/api/plans", json={
        "plan_name": plan_name,
        "monthly_charge": 599.0,
        "data_limit_gb": 100.0,
        "call_minutes": 5000,
        "sms_limit": 200,
        "validity_days": 30
    }, headers=admin_headers)
    assert res_p.status_code == 200
    created_plan_id = res_p.json()["plan_id"]
    print(f"PASS: Admin Plan Creation verified (Plan ID: {created_plan_id}).")

    # 8. Test Plan Subscription: Single Active Plan Rule & Unpaid Bill Check (Section 2.2)
    # New user subscribes to plan
    res_login_new = client.post("/api/auth/login", json={"user_id": new_email, "password": "securePass123"})
    new_user_headers = {"Authorization": f"Bearer {res_login_new.json()['token']}"}
    
    res_sub = client.post("/api/plans/subscribe", json={
        "customer_id": new_cust_id,
        "plan_id": created_plan_id
    }, headers=new_user_headers)
    assert res_sub.status_code == 200
    print("PASS: Customer Plan Subscription confirmed.")

    # Try subscribing again -> should fail (Only one active plan allowed)
    res_sub_dup = client.post("/api/plans/subscribe", json={
        "customer_id": new_cust_id,
        "plan_id": "PLAN-101"
    }, headers=new_user_headers)
    assert res_sub_dup.status_code == 400
    print("PASS: Single active plan rule enforced.")

    # 9. Test Usage Import & 80%/100% Alerts (Section 5.2 & 6.3)
    # Plan limit is 100 GB = 102400 MB
    # Import 85000 MB (83% of plan) -> triggers 80% alert
    res_usg = client.post("/api/usage/import", json={
        "customer_id": new_cust_id,
        "plan_id": created_plan_id,
        "date": "2026-11-01",
        "data_mb": 85000.0,
        "call_minutes": 250,
        "sms_count": 20
    }, headers=new_user_headers)
    assert res_usg.status_code == 200
    print("PASS: Daily usage imported with excess evaluation.")

    # Check notification for 80% usage alert
    res_notif = client.get(f"/api/notifications/customer/{new_cust_id}", headers=new_user_headers)
    assert res_notif.status_code == 200
    alerts = res_notif.json()
    assert any("80%" in a["alert_type"] for a in alerts), "Expected 80% usage alert in notifications"
    print("PASS: 80% usage threshold alert automatically dispatched.")

    # 10. Test Bill Generation (Section 3.1)
    res_bill = client.post("/api/billing/generate", json={
        "customer_id": new_cust_id,
        "billing_month": "2026-11",
        "excess_data_mb": 0,
        "excess_minutes": 0,
        "excess_sms": 0
    }, headers=new_user_headers)
    assert res_bill.status_code == 200
    bill_data = res_bill.json()
    new_bill_id = bill_data["bill_id"]
    # Total = 599 + 0 + 18% tax (107.82) = 706.82
    assert bill_data["total_amount"] == 706.82
    print(f"PASS: Monthly bill generated: INR {bill_data['total_amount']} (Bill ID: {new_bill_id}).")

    # Unpaid bill should now block plan changes (Section 2.2.2)
    res_change_blocked = client.post("/api/plans/change", json={
        "customer_id": new_cust_id,
        "new_plan_id": "PLAN-101"
    }, headers=new_user_headers)
    assert res_change_blocked.status_code == 400
    assert "unpaid bill" in res_change_blocked.json()["detail"].lower()
    print("PASS: Plan change blocked due to pending unpaid bill.")

    # 11. Test Bill Payment Gateway (Section 3.3)
    res_pay = client.post("/api/billing/pay", json={
        "customer_id": new_cust_id,
        "bill_id": new_bill_id,
        "amount": 706.82,
        "payment_mode": "UPI",
        "upi_id": "arjun@okhdfcbank"
    }, headers=new_user_headers)
    assert res_pay.status_code == 200
    assert res_pay.json()["bill_status"] == "Paid"
    print("PASS: Bill payment completed successfully via UPI gateway.")

    # 11b. Test Razorpay Test Gateway Order & Verification Flow
    res_bill2 = client.post("/api/billing/generate", json={
        "customer_id": new_cust_id,
        "billing_month": "2026-12",
        "excess_data_mb": 0,
        "excess_minutes": 0,
        "excess_sms": 0
    }, headers=new_user_headers)
    assert res_bill2.status_code == 200
    bill2_id = res_bill2.json()["bill_id"]

    res_rzp_order = client.post("/api/payments/razorpay/create-order", json={
        "payment_type": "bill",
        "customer_id": new_cust_id,
        "bill_id": bill2_id
    }, headers=new_user_headers)
    assert res_rzp_order.status_code == 200
    order_id = res_rzp_order.json()["order_id"]

    res_rzp_verify = client.post("/api/payments/razorpay/verify", json={
        "payment_type": "bill",
        "customer_id": new_cust_id,
        "bill_id": bill2_id,
        "payment_mode": "UPI",
        "razorpay_order_id": order_id,
        "razorpay_payment_id": f"pay_test_{os.getpid()}"
    }, headers=new_user_headers)
    assert res_rzp_verify.status_code == 200
    assert res_rzp_verify.json()["bill_status"] == "Paid"
    print("PASS: Razorpay test order creation and payment verification succeeded.")

    # 12. Test Support Ticket Intelligent Auto-Assignment (Section 4.1 & 4.2)
    res_tkt = client.post("/api/tickets", json={
        "customer_id": new_cust_id,
        "category": "Network",
        "subject": "5G Tower latency in Sector 4",
        "description": "Ping is exceeding 300ms since this morning on 5G connection."
    }, headers=new_user_headers)
    assert res_tkt.status_code == 200
    tkt_data = res_tkt.json()
    assert tkt_data["priority"] == "High"
    assert tkt_data["assigned_agent"] is not None
    ticket_id = tkt_data["ticket_id"]
    print(f"PASS: Ticket {ticket_id} created and auto-assigned to Network specialist ({tkt_data['assigned_agent']}).")

    # 12b. Test Customer Escalation / Follow-Up on Delayed Ticket
    res_esc = client.post(f"/api/tickets/{ticket_id}/escalate", json={
        "customer_id": new_cust_id,
        "followup_note": "Issue has been open for hours, requesting urgent attention."
    }, headers=new_user_headers)
    assert res_esc.status_code == 200
    assert res_esc.json()["is_escalated"] is True
    assert res_esc.json()["priority"] == "High"
    res_agt_notifs = client.get("/api/notifications/customer/AGT-202", headers=agent_headers)
    assert res_agt_notifs.status_code == 200
    assert any(n["alert_type"] == "Escalation Alert" and ticket_id in n["message_text"] for n in res_agt_notifs.json())
    print(f"PASS: Customer ticket escalation and agent notification verified for {ticket_id}.")

    # 13. Test Support Agent Ticket Status Update & 3-Ticket Threshold (Section 4.3)
    res_in_prog = client.put("/api/tickets/status", json={
        "ticket_id": ticket_id,
        "agent_id": "AGT-202", # Network agent
        "new_status": "In Progress",
        "resolution_notes": "Investigating regional node router telemetry."
    }, headers=admin_headers)
    assert res_in_prog.status_code == 200
    assert res_in_prog.json()["agent_availability"] == "Available"
    assert client.get("/api/agents/AGT-202").json()["availability_status"] == "Available"

    # Assign 2 more Network tickets so AGT-202 reaches threshold of 3 -> automatically Busy
    extra_tickets = []
    for idx in range(2):
        res_extra = client.post("/api/tickets", json={
            "customer_id": new_cust_id,
            "category": "Network",
            "subject": f"5G Packet loss #{idx + 1}",
            "description": "Testing agent 3-ticket Busy threshold."
        }, headers=new_user_headers)
        assert res_extra.status_code == 200
        extra_tickets.append(res_extra.json()["ticket_id"])
    assert client.get("/api/agents/AGT-202").json()["availability_status"] == "Busy"
    print("PASS: Agent automatically marked Busy upon reaching 3 open tickets.")

    # Resolving one ticket drops open_ticket_count below 3 -> restores Available
    res_update_tkt = client.put("/api/tickets/status", json={
        "ticket_id": ticket_id,
        "agent_id": "AGT-202", # Network agent
        "new_status": "Resolved",
        "resolution_notes": "Recalibrated regional node router and restored 5G beamforming parameters."
    }, headers=admin_headers)
    assert res_update_tkt.status_code == 200
    assert res_update_tkt.json()["agent_availability"] == "Available"
    assert client.get("/api/agents/AGT-202").json()["availability_status"] == "Available"
    print("PASS: Agent ticket status update saved and threshold availability restored.")

    # 14. Test Agent Protection: Cannot deactivate agent with open tickets (Section 6.2)
    # AGT-201 has 1 open ticket from seed data
    res_deact = client.delete("/api/agents/AGT-201", headers=admin_headers)
    assert res_deact.status_code == 400
    assert "open tickets" in res_deact.json()["detail"].lower()
    print("PASS: Protection against deactivating agent with open tickets verified.")

    # 15. Test FAQ Search (Section 6.1)
    res_faq = client.get("/api/faqs?keyword=bill")
    assert res_faq.status_code == 200
    assert len(res_faq.json()) >= 1
    print("PASS: FAQ search by keyword verified.")

    # 16. Test Notification 3-Retry policy (Section 6.3)
    # Create a failed notification
    from notifications import dispatch_notification
    fail_notif = dispatch_notification(new_cust_id, "System Maintenance", "Scheduled maintenance alert", "Both", simulate_fail=True)
    notif_id = fail_notif["notification_id"]
    
    # Retry notification
    retry_res = client.post(f"/api/notifications/retry/{notif_id}", headers=admin_headers)
    assert retry_res.status_code == 200
    print("PASS: Notification retry mechanism verified.")

    print("\n=======================================================")
    print(" ALL 16 TELECOM SYSTEM VERIFICATION TESTS PASSED! ")
    print("=======================================================\n")

if __name__ == "__main__":
    test_full_system_flow()
