# Telecom Customer Support System

**Author**: Soudish Laha  
**Roll Number**: 13000124127  
**Software Engineering Project & Specification Implementation**

---

## 📌 Project Overview

This is a full-stack **Telecom Customer Support System** developed in strict conformance with the Software Requirements Specification (SRS), Data Flow Diagrams (Level 0 Context, Level 1 TCSS, Level 2 Billing & Support Tickets), and the Data Dictionary (Data Stores D1 through D8).

The project features a **FastAPI backend** (Python) with a relational SQLite database (WAL mode) and a **React + TypeScript + Tailwind CSS** frontend powered by Vite and Lucide Icons.

---

## 🚀 Key Functional Modules Implemented

### 1. Login & Authentication (DFD Process 0.1 & Data Store D1)
- **1.1. User Registration**:
  - Full Name, Mobile Number, Email, Password, Confirm Password, Address.
  - Automatically generates unique Customer ID (`CUST-XXXXX`).
  - Sends verification code and welcome alert into Notification Log.
  - Validates duplicate phone/email, password mismatch, and minimum length.
- **1.2. User Login & Credential Verification**:
  - Log in via email or mobile number.
  - **Account Lockout after 5 failed login attempts** (`account_status = 'Locked'`).
  - Error messages for invalid credentials, lockout status, or inactive accounts.
- **1.2.2. Role-Based Access Control (RBAC)**:
  - Three distinct roles: **Customer**, **Support Agent**, and **Administrator**.
  - Route and feature guards with role switching in demo mode.
- **1.3. Password & Session Management**:
  - **1.3.1. Password Reset**: OTP verification sent to registered contact; resets lockout and validates new password.
  - **1.3.2. Session Timeout**: Automatic logout warning after **15 minutes of user inactivity**.

---

### 2. Plan Management (DFD Process 0.2 & Data Store D2)
- **2.1. Plan Administration (Admin)**:
  - Add, edit, or toggle active/inactive status of mobile service plans.
  - Parameters: Plan Name, Monthly Charge, Data Limit (GB), Call Minutes, SMS Limit, Validity Days.
  - Validates duplicate names and non-negative values.
- **2.2. Plan Subscription (Customer)**:
  - **2.2.1. Subscribe to Plan**: Enforces the **single active plan rule** (only 1 active plan per customer at a time).
  - **2.2.2. Change or Deactivate Plan**: Allows upgrading/downgrading or deactivating plan. **Prevents plan changes if any unpaid bill is pending**.

---

### 3. Billing & Payment (DFD Process 0.3, Data Stores D4 & D5)
- **3.1. Bill Generation**:
  - Generates itemised bills: `Total = Plan Charge + Excess-Usage Charge + 18% Tax (GST)`.
  - Sets due date to 15 days from generation; initial status `Unpaid`.
  - Dispatches bill generation notification.
- **3.2. Bill Viewing**:
  - Detailed itemised breakdown: Base plan fee, excess data/calls/SMS, GST, and late fees.
  - Filter by billing month and inspect invoices.
- **3.3. Bill Payment Gateway**:
  - Multi-mode payment gateway: **UPI (VPA)**, **Credit/Debit Card**, and **Net Banking**.
  - **Late fee added dynamically** if current date exceeds the bill due date.
  - Records successful payments into **Payment Master (D5)** with unique transaction IDs.
  - Simulates payment gateway failure toggle for error-handling demonstration.
  - Downloadable and printable payment receipt.

---

### 4. Support Ticket Management (DFD Process 0.4, Data Stores D6 & D7)
- **4.1. Ticket Registration (Customer)**:
  - Categories: `Billing`, `Network`, `Plan`, `Device`, `Other`.
  - Auto-priority assignment (`High`, `Medium`, `Low`).
- **4.2. Intelligent Ticket Auto-Assignment Algorithm**:
  - Evaluates active agents whose `skill_area` matches ticket category.
  - Selects the available agent with the **fewest open tickets**.
  - Increments agent's `open_ticket_count`. If no agent is available, marks ticket as `Waiting` in queue.
- **4.3. Ticket Status Update (Support Agent)**:
  - Agent transitions status: `Open` ➔ `In Progress` ➔ `Resolved` ➔ `Closed`.
  - Requires **mandatory resolution notes**.
  - Automatically decrements agent's open ticket workload when resolved.
- **4.4. Ticket Tracking (Customer)**:
  - Real-time tracking view showing ticket status, assigned agent name, department, contact, and resolution notes.

---

### 5. Usage Management (DFD Process 0.2 & Data Store D3)
- **5.1. Usage Monitoring (Customer)**:
  - Real-time gauge metrics for 5G Data (GB/MB), Call Minutes, and SMS Count.
  - Interactive date range filter (`from_date` to `to_date`).
  - Displays remaining balances and excess metrics.
- **5.2. Network Usage Data Ingestion Feed (Admin Simulation)**:
  - Ingests daily Call Detail Records (CDRs) from network switches.
  - Calculates excess consumption over active plan limits.
  - **Automatically dispatches alerts when usage crosses 80% and 100% plan thresholds**.

---

### 6. Support Services & Notifications (DFD Process 0.5 & Data Store D8)
- **6.1. FAQ Knowledgebase Search**:
  - Instant search across questions and answers by keyword and category filters.
- **6.2. Agent Management (Admin)**:
  - Add, edit, or deactivate agents with department, shift (`Morning`, `Evening`, `Night`), and skill area.
  - **Protected Deactivation**: Prevents deactivating or marking an agent offline if they have open tickets.
- **6.3. Alert & Notification System (D8 Notification Log)**:
  - Automated triggers on Bill Generation, Subscription Changes, Ticket Updates, and Usage Thresholds (80% / 100%).
  - Multi-channel delivery (`Email`, `SMS`, `Both`).
  - **Automated 3-attempt retry policy** for failed notifications.

---

### 7. AI Customer Support Assistant ("Aura" powered by Google Gemini)
- **Embedded Floating Chatbot**: Accessible from the bottom-right corner across all portal pages.
- **Real-Time Custom Data Grounding**:
  - Connects dynamically to live customer account data (active plan, remaining validity days, consumed 5G data, unpaid bills).
  - Ingests the full official **Service Plan Master** catalog and **FAQ Knowledgebase**.
- **Google Gemini API Integration**:
  - Connects directly to Google Gemini models (`gemini-1.5-flash`, `gemini-2.0-flash`).
  - Features an in-app **API Key Configuration Drawer** (⚙️) with local browser persistence.
  - Built-in **intelligent fallback mode**: accurately answers data balance, plan recommendations, and FAQ questions even before an external API key is entered.

---

## 🗄️ Database Mapping (Data Dictionary D1 – D8)

| Code | Table Name | Key Attributes |
|---|---|---|
| **D1** | `customer_master` | `customer_id`, `name`, `phone_no`, `email`, `password_hash`, `role`, `account_status`, `failed_login_count`, `active_plan_id` |
| **D2** | `service_plan_master` | `plan_id`, `plan_name`, `monthly_charge`, `data_limit_gb`, `call_minutes`, `sms_limit`, `validity_days`, `plan_status` |
| **D3** | `usage_record` | `usage_id`, `customer_id`, `plan_id`, `usage_date`, `data_mb`, `call_minutes`, `sms_count`, `excess_data_mb`, `excess_minutes` |
| **D4** | `bill_master` | `bill_id`, `customer_id`, `billing_month`, `plan_charge`, `excess_charge`, `tax_amount`, `late_fee`, `total_amount`, `due_date`, `payment_status` |
| **D5** | `payment_master` | `payment_id`, `bill_id`, `customer_id`, `amount`, `payment_mode`, `transaction_id`, `payment_status`, `payment_date` |
| **D6** | `support_ticket` | `ticket_id`, `customer_id`, `category`, `subject`, `description`, `priority`, `status`, `agent_id`, `resolution_notes`, `created_time` |
| **D7** | `agent_master` | `agent_id`, `name`, `department`, `skill_area`, `phone_no`, `email`, `shift`, `availability_status`, `open_ticket_count` |
| **D8** | `notification_log` | `notification_id`, `customer_id`, `alert_type`, `message_text`, `channel`, `sent_time`, `delivery_status`, `retry_count` |

---

## 🔑 Pre-Configured Demo Credentials

The database is pre-seeded with realistic accounts:

| Role | User ID / Email | Password | Notes |
|---|---|---|---|
| **Customer** | `rajesh@example.com` (or `9876543210`) | `customer123` | Active 5G Super Saver plan, usage logs, unpaid bill |
| **Customer** | `priya@example.com` (or `9876543211`) | `customer123` | Active Postpaid Infinity plan |
| **Support Agent (Billing)** | `agent.billing@telecom.com` | `agent123` | Skill: Billing (Ananya Sharma) |
| **Support Agent (Network)** | `agent.network@telecom.com` | `agent123` | Skill: Network (Vikram Malhotra) |
| **Support Agent (Plan)** | `agent.plan@telecom.com` | `agent123` | Skill: Plan (Rohan Patel) |
| **Support Agent (Device)** | `agent.device@telecom.com` | `agent123` | Skill: Device (Pooja Verma) |
| **Administrator** | `admin@telecom.com` | `admin123` | Executive Admin Console |

> *A convenient 1-click Demo Role Switcher is available in both the top Navbar and login screen.*

---

## 🏃 Running the Application

### Option A: Launch Everything with One Click
Double-click `run_all.bat` in the project root directory.

### Option B: Run Backend and Frontend Separately
1. **Backend**:
   ```bash
   cd backend
   python main.py
   ```
   Backend runs on `http://127.0.0.1:8000`  
   Interactive OpenAPI / Swagger Documentation: `http://127.0.0.1:8000/docs`

2. **Frontend**:
   ```bash
   cd frontend
   npm run dev
   ```
   Frontend runs on `http://localhost:5173`

---

## 🧪 Automated Test Suite Verification

Run the comprehensive test suite verifying all 16 core requirements:
```bash
python backend/test_api.py
```
Test results verify:
1. User registration & duplicate check
2. 5 failed login attempts lockout
3. OTP password reset & unlock
4. Admin plan creation & validation
5. Customer plan subscription & single active plan rule
6. Daily usage ingestion with excess calculation
7. 80% & 100% threshold alerts
8. Monthly bill generation with 18% tax
9. Plan change blocked on pending unpaid bills
10. UPI / Card / NetBanking payment gateway execution
11. Ticket auto-assignment by skill & minimum workload
12. Agent status update with mandatory resolution remarks
13. Protected agent deactivation
14. FAQ search by keyword and category
15. Notification log & 3-retry handling
