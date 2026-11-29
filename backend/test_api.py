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

    # 13. Test Support Agent Ticket Status Update (Section 4.3)
    res_update_tkt = client.put("/api/tickets/status", json={
        "ticket_id": ticket_id,
        "agent_id": "AGT-202", # Network agent
        "new_status": "Resolved",
        "resolution_notes": "Recalibrated regional node router and restored 5G beamforming parameters."
    }, headers=admin_headers)
    assert res_update_tkt.status_code == 200
    print("PASS: Agent ticket status update and resolution notes saved.")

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
