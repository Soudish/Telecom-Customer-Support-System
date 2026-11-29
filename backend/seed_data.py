import random
from datetime import datetime, timedelta
from database import init_db, get_db
from auth import hash_password

def seed():
    init_db()
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Check if already seeded
        cursor.execute("SELECT COUNT(*) as cnt FROM customer_master")
        if cursor.fetchone()["cnt"] > 0:
            print("Database already seeded. Skipping...")
            return

        print("Seeding Telecom Customer Support System database...")
        now = datetime.now()
        now_str = now.strftime("%Y-%m-%d %H:%M:%S")

        # 1. Seed Service Plans (D2)
        plans = [
            ("PLAN-101", "5G Unlimited Starter", 399.0, 30.0, 1000, 100, 28, "Active"),
            ("PLAN-102", "5G Super Saver", 699.0, 75.0, 3000, 300, 56, "Active"),
            ("PLAN-103", "Postpaid Infinity Pro", 999.0, 150.0, 10000, 500, 84, "Active"),
            ("PLAN-104", "Ultra Fiber Gigabit", 1499.0, 500.0, 15000, 1000, 30, "Active"),
            ("PLAN-105", "Emergency Talk & Text", 199.0, 5.0, 500, 50, 28, "Active"),
            ("PLAN-106", "Legacy 4G Standard", 299.0, 15.0, 600, 50, 28, "Inactive"),
        ]
        cursor.executemany("""
        INSERT INTO service_plan_master 
        (plan_id, plan_name, monthly_charge, data_limit_gb, call_minutes, sms_limit, validity_days, plan_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, plans)

        # 2. Seed Administrator (D1)
        cursor.execute("""
        INSERT INTO customer_master 
        (customer_id, name, phone_no, email, address, password_hash, role, notification_preference, account_status, failed_login_count, last_updated)
        VALUES (?, ?, ?, ?, ?, ?, 'Administrator', 'Email', 'Active', 0, ?)
        """, ("ADMIN-001", "Telecom Administrator", "9990001111", "admin@telecom.com", "Telecom HQ Tower, Executive Floor", hash_password("admin123"), now_str))

        # 3. Seed Support Agents (D7 & D1)
        agents = [
            ("AGT-201", "Ananya Sharma", "Billing & Payments", "Billing", "9811122201", "agent.billing@telecom.com", "Morning", "Available", 0),
            ("AGT-202", "Vikram Malhotra", "Network Operations (NOC)", "Network", "9811122202", "agent.network@telecom.com", "Morning", "Available", 0),
            ("AGT-203", "Rohan Patel", "Customer Care Services", "Plan", "9811122203", "agent.plan@telecom.com", "Evening", "Available", 0),
            ("AGT-204", "Pooja Verma", "Hardware & SIM Diagnostics", "Device", "9811122204", "agent.device@telecom.com", "Evening", "Available", 0),
            ("AGT-205", "Kunal Ghosh", "General Helpdesk", "Other", "9811122205", "agent.other@telecom.com", "Night", "Available", 0),
        ]
        
        for agt in agents:
            cursor.execute("""
            INSERT INTO agent_master 
            (agent_id, name, department, skill_area, phone_no, email, shift, availability_status, open_ticket_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, agt)

            cursor.execute("""
            INSERT INTO customer_master 
            (customer_id, name, phone_no, email, address, password_hash, role, notification_preference, account_status, failed_login_count, last_updated)
            VALUES (?, ?, ?, ?, ?, ?, 'Support Agent', 'Email', 'Active', 0, ?)
            """, (agt[0], agt[1], agt[4], agt[5], f"Support Center Desk {agt[0]}", hash_password("agent123"), now_str))

        # 4. Seed Customers (D1)
        cust1_id = "CUST-10001"
        cust2_id = "CUST-10002"
        
        cursor.execute("""
        INSERT INTO customer_master 
        (customer_id, name, phone_no, email, address, password_hash, role, notification_preference, account_status, failed_login_count, active_plan_id, plan_subscribed_date, last_updated)
        VALUES (?, ?, ?, ?, ?, ?, 'Customer', 'Both', 'Active', 0, 'PLAN-102', ?, ?)
        """, (cust1_id, "Rajesh Kumar", "9876543210", "rajesh@example.com", "Flat 402, Sunshine Heights, Bangalore", hash_password("customer123"), (now - timedelta(days=25)).strftime("%Y-%m-%d %H:%M:%S"), now_str))

        cursor.execute("""
        INSERT INTO customer_master 
        (customer_id, name, phone_no, email, address, password_hash, role, notification_preference, account_status, failed_login_count, active_plan_id, plan_subscribed_date, last_updated)
        VALUES (?, ?, ?, ?, ?, ?, 'Customer', 'Both', 'Active', 0, 'PLAN-103', ?, ?)
        """, (cust2_id, "Priya Singh", "9876543211", "priya@example.com", "House 12, Park Street, New Delhi", hash_password("customer123"), (now - timedelta(days=40)).strftime("%Y-%m-%d %H:%M:%S"), now_str))

        # 5. Seed Usage Records (D3) for Rajesh (Plan 102: 75 GB = 76800 MB, 3000 mins, 300 sms)
        # 10 days of past usage
        for i in range(1, 11):
            usage_date = (now - timedelta(days=i)).strftime("%Y-%m-%d")
            data_mb = random.randint(2500, 6000)
            call_mins = random.randint(30, 90)
            sms_cnt = random.randint(2, 10)
            cursor.execute("""
            INSERT INTO usage_record
            (usage_id, customer_id, plan_id, usage_date, data_mb, call_minutes, sms_count, excess_data_mb, excess_minutes, excess_sms)
            VALUES (?, ?, 'PLAN-102', ?, ?, ?, ?, 0, 0, 0)
            """, (f"USG-10{i:02d}", cust1_id, usage_date, data_mb, call_mins, sms_cnt))

        # 6. Seed Bills (D4)
        past_month = (now - timedelta(days=35)).strftime("%Y-%m")
        cursor.execute("""
        INSERT INTO bill_master
        (bill_id, customer_id, billing_month, plan_charge, excess_charge, tax_amount, late_fee, total_amount, due_date, payment_status, paid_date)
        VALUES (?, ?, ?, 699.0, 50.0, 134.82, 0, 883.82, ?, 'Paid', ?)
        """, ("BILL-9001", cust1_id, past_month, (now - timedelta(days=20)).strftime("%Y-%m-%d"), (now - timedelta(days=22)).strftime("%Y-%m-%d %H:%M:%S")))

        # Seed Payment Master (D5) for past paid bill
        cursor.execute("""
        INSERT INTO payment_master
        (payment_id, bill_id, customer_id, amount, payment_mode, transaction_id, payment_status, payment_date)
        VALUES (?, 'BILL-9001', ?, 883.82, 'UPI', 'TXN-98432109', 'Success', ?)
        """, ("PAY-8001", cust1_id, (now - timedelta(days=22)).strftime("%Y-%m-%d %H:%M:%S")))

        # Current month unpaid bill
        curr_month = now.strftime("%Y-%m")
        due_date_curr = (now + timedelta(days=10)).strftime("%Y-%m-%d")
        cursor.execute("""
        INSERT INTO bill_master
        (bill_id, customer_id, billing_month, plan_charge, excess_charge, tax_amount, late_fee, total_amount, due_date, payment_status)
        VALUES (?, ?, ?, 699.0, 0.0, 125.82, 0, 824.82, ?, 'Unpaid')
        """, ("BILL-9002", cust1_id, curr_month, due_date_curr))

        # 7. Seed Support Tickets (D6)
        cursor.execute("""
        INSERT INTO support_ticket
        (ticket_id, customer_id, category, subject, description, priority, status, agent_id, resolution_notes, created_time, assigned_time, last_updated)
        VALUES (?, ?, 'Billing', 'Double deduction on auto-debit', 'I was charged twice during last payment cycle. Please verify and refund excess.', 'High', 'In Progress', 'AGT-201', 'Verified payment log. Refund voucher initiated.', ?, ?, ?)
        """, ("TKT-5001", cust1_id, (now - timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S"), (now - timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S"), (now - timedelta(days=2)).strftime("%Y-%m-%d %H:%M:%S")))
        
        # Update agent ticket count
        cursor.execute("UPDATE agent_master SET open_ticket_count = 1 WHERE agent_id = 'AGT-201'")

        cursor.execute("""
        INSERT INTO support_ticket
        (ticket_id, customer_id, category, subject, description, priority, status, agent_id, resolution_notes, created_time, assigned_time, resolved_time, last_updated)
        VALUES (?, ?, 'Network', 'Call dropping on 5G roaming', 'Frequent call drops noticed in Sector 14 area during peak afternoon hours.', 'High', 'Resolved', 'AGT-202', 'Tower 49 calibrated. Azimuth angle adjusted. Signal levels verified optimal.', ?, ?, ?, ?)
        """, ("TKT-5002", cust1_id, (now - timedelta(days=7)).strftime("%Y-%m-%d %H:%M:%S"), (now - timedelta(days=7)).strftime("%Y-%m-%d %H:%M:%S"), (now - timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S"), (now - timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S")))

        # 8. Seed Notification Logs (D8)
        cursor.execute("""
        INSERT INTO notification_log
        (notification_id, customer_id, alert_type, message_text, channel, sent_time, delivery_status, retry_count, is_read)
        VALUES (?, ?, 'Bill Generation', 'Your bill for %s of amount ₹824.82 is generated. Due date: %s', 'Both', ?, 'Delivered', 0, 0)
        """ % (curr_month, due_date_curr), ("NOTIF-7001", cust1_id, (now - timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")))

        cursor.execute("""
        INSERT INTO notification_log
        (notification_id, customer_id, alert_type, message_text, channel, sent_time, delivery_status, retry_count, is_read)
        VALUES (?, ?, 'Ticket Update', 'Your ticket TKT-5001 has been assigned to support agent Ananya Sharma.', 'Email', ?, 'Delivered', 0, 1)
        """, ("NOTIF-7002", cust1_id, (now - timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S")))

        cursor.execute("""
        INSERT INTO notification_log
        (notification_id, customer_id, alert_type, message_text, channel, sent_time, delivery_status, retry_count, is_read)
        VALUES (?, ?, 'Usage Limit (80%)', 'Notice: You have consumed 80% of your monthly plan data quota.', 'SMS', ?, 'Delivered', 0, 0)
        """, ("NOTIF-7003", cust1_id, (now - timedelta(days=4)).strftime("%Y-%m-%d %H:%M:%S")))

        # 9. Seed FAQ Knowledgebase (6.1)
        faqs = [
            ("FAQ-01", "Billing", "How is my monthly bill calculated?", "Your monthly bill consists of your base plan subscription charge + excess usage charges (if any usage exceeds your plan data/call/SMS limits) + 18% standard regulatory tax/GST."),
            ("FAQ-02", "Billing", "What happens if I miss the bill payment due date?", "If payment is not completed on or before the due date, a nominal late fee (5% of the pending balance + ₹50 convenience fee) will be added to your account."),
            ("FAQ-03", "Billing", "Which payment modes are supported?", "We support Instant UPI (Google Pay, PhonePe, Paytm, BHIM), Credit/Debit Cards (Visa, MasterCard, RuPay), and Net Banking across major banks."),
            ("FAQ-04", "Plans", "Can I have multiple active plans simultaneously?", "In accordance with telecom regulations, only one active plan is permitted per customer profile at any given time. You can upgrade, downgrade, or deactivate your existing plan."),
            ("FAQ-05", "Plans", "Why was my plan upgrade or deactivation blocked?", "Plan changes require all outstanding unpaid bills to be cleared first. Once past dues are paid, you can switch or deactivate your plan immediately."),
            ("FAQ-06", "Network", "How do I troubleshoot slow internet or 5G connectivity?", "Toggle Airplane mode ON for 10 seconds and turn it OFF. Ensure Data Roaming is enabled if traveling, and confirm your APN settings are set to 'telecom.net'."),
            ("FAQ-07", "Network", "How are support tickets assigned?", "Our intelligent routing engine automatically matches your ticket's category with specialized agents (e.g. NOC engineers for Network issues) and assigns it to the available agent with the lowest open ticket workload."),
            ("FAQ-08", "Device", "How do I request an eSIM or SIM replacement?", "Raise a support ticket under the 'Device' category with your IMEI and alternate contact number. An agent will verify your KYC and dispatch the QR code."),
            ("FAQ-09", "General", "How do I reset my account password?", "Click on 'Forgot Password' on the login screen, enter your registered email or mobile number, and submit the 6-digit OTP sent to your device."),
            ("FAQ-10", "General", "Why was my account locked?", "For security, accounts are temporarily locked after 5 consecutive failed login attempts. You can unlock your account by using the OTP-based Password Reset option or contacting admin.")
        ]
        cursor.executemany("""
        INSERT INTO faq_articles (faq_id, category, question, answer)
        VALUES (?, ?, ?, ?)
        """, faqs)

    print("Seed complete! Preloaded plans, customers, agents, bills, usage, and FAQs.")

if __name__ == "__main__":
    seed()
