import sqlite3
import os
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "telecom.db")

def get_connection():
    conn = sqlite3.connect(DB_PATH, timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn

@contextmanager
def get_db():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def init_db():
    with get_db() as conn:
        cursor = conn.cursor()
        
        # D1: Customer Master
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS customer_master (
            customer_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            phone_no TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            address TEXT,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'Customer', -- 'Customer', 'Support Agent', 'Administrator'
            notification_preference TEXT DEFAULT 'Both', -- 'Email', 'SMS', 'Both'
            account_status TEXT DEFAULT 'Active', -- 'Active', 'Inactive', 'Locked'
            failed_login_count INTEGER DEFAULT 0,
            active_plan_id TEXT,
            plan_subscribed_date TEXT,
            last_updated TEXT NOT NULL
        )
        """)

        # D2: Service Plan Master
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS service_plan_master (
            plan_id TEXT PRIMARY KEY,
            plan_name TEXT UNIQUE NOT NULL,
            monthly_charge REAL NOT NULL,
            data_limit_gb REAL NOT NULL,
            call_minutes INTEGER NOT NULL,
            sms_limit INTEGER NOT NULL,
            validity_days INTEGER NOT NULL,
            plan_status TEXT DEFAULT 'Active' -- 'Active', 'Inactive'
        )
        """)

        # D3: Usage Record
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS usage_record (
            usage_id TEXT PRIMARY KEY,
            customer_id TEXT NOT NULL,
            plan_id TEXT,
            usage_date TEXT NOT NULL,
            data_mb REAL NOT NULL DEFAULT 0,
            call_minutes INTEGER NOT NULL DEFAULT 0,
            sms_count INTEGER NOT NULL DEFAULT 0,
            excess_data_mb REAL NOT NULL DEFAULT 0,
            excess_minutes INTEGER NOT NULL DEFAULT 0,
            excess_sms INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (customer_id) REFERENCES customer_master (customer_id)
        )
        """)

        # D4: Bill Master
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS bill_master (
            bill_id TEXT PRIMARY KEY,
            customer_id TEXT NOT NULL,
            billing_month TEXT NOT NULL, -- e.g. '2026-10'
            plan_charge REAL NOT NULL,
            excess_charge REAL NOT NULL,
            tax_amount REAL NOT NULL,
            late_fee REAL NOT NULL DEFAULT 0,
            total_amount REAL NOT NULL,
            due_date TEXT NOT NULL,
            payment_status TEXT NOT NULL DEFAULT 'Unpaid', -- 'Unpaid', 'Paid'
            paid_date TEXT,
            FOREIGN KEY (customer_id) REFERENCES customer_master (customer_id),
            UNIQUE(customer_id, billing_month)
        )
        """)

        # D5: Payment Master
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS payment_master (
            payment_id TEXT PRIMARY KEY,
            bill_id TEXT NOT NULL,
            customer_id TEXT NOT NULL,
            amount REAL NOT NULL,
            payment_mode TEXT NOT NULL, -- 'UPI', 'Card', 'Net Banking'
            transaction_id TEXT UNIQUE NOT NULL,
            payment_status TEXT NOT NULL, -- 'Success', 'Failed'
            payment_date TEXT NOT NULL,
            FOREIGN KEY (bill_id) REFERENCES bill_master (bill_id),
            FOREIGN KEY (customer_id) REFERENCES customer_master (customer_id)
        )
        """)

        # D6: Support Ticket
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS support_ticket (
            ticket_id TEXT PRIMARY KEY,
            customer_id TEXT NOT NULL,
            category TEXT NOT NULL, -- 'Billing', 'Network', 'Plan', 'Device', 'Other'
            subject TEXT NOT NULL,
            description TEXT NOT NULL,
            priority TEXT NOT NULL, -- 'High', 'Medium', 'Low'
            status TEXT NOT NULL DEFAULT 'Open', -- 'Open', 'In Progress', 'Resolved', 'Closed', 'Waiting'
            agent_id TEXT,
            resolution_notes TEXT DEFAULT '',
            created_time TEXT NOT NULL,
            assigned_time TEXT,
            resolved_time TEXT,
            last_updated TEXT NOT NULL,
            FOREIGN KEY (customer_id) REFERENCES customer_master (customer_id)
        )
        """)

        # D7: Agent Master
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS agent_master (
            agent_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            department TEXT NOT NULL,
            skill_area TEXT NOT NULL, -- 'Billing', 'Network', 'Plan', 'Device', 'Other'
            phone_no TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            shift TEXT NOT NULL, -- 'Morning', 'Evening', 'Night'
            availability_status TEXT DEFAULT 'Available', -- 'Available', 'Busy', 'Offline'
            open_ticket_count INTEGER DEFAULT 0
        )
        """)

        # D8: Notification Log
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS notification_log (
            notification_id TEXT PRIMARY KEY,
            customer_id TEXT NOT NULL,
            alert_type TEXT NOT NULL, -- 'Bill Generation', 'Subscription Change', 'Ticket Update', 'Usage Limit (80%)', 'Usage Limit (100%)', 'Password Reset'
            message_text TEXT NOT NULL,
            channel TEXT NOT NULL DEFAULT 'Both', -- 'Email', 'SMS', 'Both'
            sent_time TEXT NOT NULL,
            delivery_status TEXT NOT NULL DEFAULT 'Delivered', -- 'Delivered', 'Retrying', 'Failed'
            retry_count INTEGER NOT NULL DEFAULT 0,
            is_read INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (customer_id) REFERENCES customer_master (customer_id)
        )
        """)

        # FAQs
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS faq_articles (
            faq_id TEXT PRIMARY KEY,
            category TEXT NOT NULL,
            question TEXT NOT NULL,
            answer TEXT NOT NULL
        )
        """)

        # Password Reset OTP Store
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS password_resets (
            identifier TEXT PRIMARY KEY, -- email or phone
            otp TEXT NOT NULL,
            expires_at TEXT NOT NULL
        )
        """)

        # Persistent Session Store (survives server reloads)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_sessions (
            token TEXT PRIMARY KEY,
            user_json TEXT NOT NULL,
            last_activity REAL NOT NULL
        )
        """)

        # Ensure escalation columns exist on existing support_ticket databases
        cursor.execute("PRAGMA table_info(support_ticket)")
        ticket_cols = {row["name"] for row in cursor.fetchall()}
        if "is_escalated" not in ticket_cols:
            cursor.execute("ALTER TABLE support_ticket ADD COLUMN is_escalated INTEGER NOT NULL DEFAULT 0")
        if "customer_followup" not in ticket_cols:
            cursor.execute("ALTER TABLE support_ticket ADD COLUMN customer_followup TEXT DEFAULT ''")
        if "escalated_time" not in ticket_cols:
            cursor.execute("ALTER TABLE support_ticket ADD COLUMN escalated_time TEXT")
