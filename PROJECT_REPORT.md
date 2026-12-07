# TELECOM CUSTOMER SUPPORT SYSTEM (TCSS)
## Comprehensive Software Engineering Project Report

---

**Student Author**: Soudish Laha  
**Academic Subject**: Software Engineering (CS/IT)  
**Project GitHub Repository**: [https://github.com/Soudish/Telecom-Customer-Support-System](https://github.com/Soudish/Telecom-Customer-Support-System)  
**Date of Submission**: November 2026  

---

## 📑 Table of Contents
1. [Executive Summary & Abstract](#1-executive-summary--abstract)
2. [Introduction & Problem Formulation](#2-introduction--problem-formulation)
   - 2.1 Background
   - 2.2 Inadequacies of Traditional Systems
   - 2.3 Proposed Solution & System Objectives
3. [Software Requirements Specification (SRS)](#3-software-requirements-specification-srs)
   - 3.1 Functional Requirements (FR1 to FR7)
   - 3.2 Non-Functional Requirements (NFR)
   - 3.3 Hardware and Software Operating Environment
4. [System Architecture & Structured Analysis](#4-system-architecture--structured-analysis)
   - 4.1 System Architectural Topology
   - 4.2 Data Flow Diagrams (DFDs)
     - Level 0: Context Diagram
     - Level 1: TCSS Functional Subsystems
     - Level 2: Billing & Payment Subsystem
     - Level 2: Support Ticket Lifecycle Subsystem
5. [Database Design & Data Dictionary](#5-database-design--data-dictionary)
   - 5.1 Entity-Relationship (ER) Modeling
   - 5.2 Relational Schema & Data Stores (D1 through D8)
6. [Core Algorithms & Business Logic](#6-core-algorithms--business-logic)
   - 6.1 Intelligent Ticket Auto-Assignment by Department & Workload
   - 6.2 CDR Usage Ingestion & 80%/100% Threshold Alert Engine
   - 6.3 Mid-Cycle Plan Switching & Payment Gateway Verification
   - 6.4 Security: 5-Strike Lockout & 15-Minute Inactivity Session Timeout
7. [AI Customer Support Agent Integration](#7-ai-customer-support-agent-integration)
   - 7.1 Google Gemini Integration & Custom Grounding
   - 7.2 Context Injection Pipeline
   - 7.3 Dual-Engine Fallback Architecture
8. [Testing, Verification & Quality Assurance](#8-testing-verification--quality-assurance)
   - 8.1 Automated Test Suite Structure
   - 8.2 Comprehensive Test Execution Matrix (16 Cases)
9. [User Interface & Subsystem Walkthrough](#9-user-interface--subsystem-walkthrough)
   - 9.1 Customer Portal
   - 9.2 Support Agent Portal
   - 9.3 Administrator Portal
10. [Deployment & Operations](#10-deployment--operations)
    - 10.1 Dual-Process Local Launcher
    - 10.2 Production Cloud Deployment
11. [Conclusion & Future Scope](#11-conclusion--future-scope)
12. [References](#12-references)

---

## 1. Executive Summary & Abstract

The **Telecom Customer Support System (TCSS)** is an enterprise-grade, full-stack software application engineered to address the operational and service challenges encountered by modern telecommunications network service providers. Developed in rigorous conformance with structured Software Engineering methodologies, the system integrates customer lifecycle management, subscription administration, daily network Call Detail Record (CDR) usage tracking, automated itemised billing, intelligent support ticket routing, multi-channel notification dispatch, and generative AI support.

The system is constructed upon a decoupled, three-tier architecture comprising a **FastAPI (Python)** backend, an **SQLite relational database** configured with Write-Ahead Logging (WAL) and foreign-key constraints, and a responsive **React 19 + TypeScript + Tailwind CSS** frontend. Furthermore, the platform incorporates an embedded conversational AI assistant ("Aura") powered by the **Google Gemini API**, dynamically grounded in live database state to provide real-time plan recommendations, balance verifications, and diagnostic troubleshooting.

---

## 2. Introduction & Problem Formulation

### 2.1 Background
The telecommunication industry serves as the backbone of modern digital connectivity. Millions of mobile subscribers consume gigabytes of 5G data, place voice calls, and transmit messages daily. Maintaining customer satisfaction demands robust infrastructure for self-service plan management, clear transparent billing, rapid technical fault resolution, and automated consumption monitoring.

### 2.2 Inadequacies of Traditional Systems
Legacy telecom customer portals and back-office management tools exhibit critical shortcomings:
1. **Disjointed Support Channels**: Support inquiries are frequently delayed due to manual routing, leading to unbalanced agent workloads and prolonged Mean Time to Resolution (MTTR).
2. **Opaque Usage Billing & "Bill Shock"**: Subscribers often receive unexpected bills due to lack of real-time threshold notifications before exceeding quotas.
3. **Vulnerable Session Management**: Weak authentication controls allow credential stuffing, while indefinite session durations expose users to cross-site request forgery and physical workstation interception.
4. **Arbitrary Plan Overwriting**: Traditional systems permit mid-cycle plan switches without calculating remaining validity or warning users of forfeited data balances.

### 2.3 Proposed Solution & System Objectives
The TCSS project resolves these challenges by providing:
- **Intelligent Workload-Aware Ticket Routing**: Automatically assigns incoming customer support tickets to the most qualified agent possessing the lowest active ticket workload.
- **Automated Quota Alerts**: Continuously evaluates daily usage against plan limits, dispatching automated notices at 80% consumption and alerts at 100% quota exhaustion.
- **Guarded Plan Subscription & Integrated Payment Gateway**: Enforces the single active plan rule, protects active mid-cycle plans with forfeiture warnings, blocks changes when unpaid dues exist, and handles upfront payments with instant transaction receipts.
- **Defense-in-Depth Authentication**: Implements SHA-256 salted password hashing, an automatic 5-consecutive-failure account lockout policy, OTP-based recovery, and an automated 15-minute inactivity session termination.
- **Generative AI Support Agent**: Deploys a Google Gemini-driven conversational assistant grounded in actual database records.

---

## 3. Software Requirements Specification (SRS)

### 3.1 Functional Requirements

```mermaid
mindmap
  root((TCSS Functional Modules))
    FR1: Identity & Authentication
      User Registration CUST-ID
      5-Strike Lockout Policy
      OTP Password Reset
      15-Min Inactivity Timeout
      Role-Based Access Control
    FR2: Service Plan Management
      Admin Catalog CRUD
      Single Active Plan Rule
      Mid-Cycle Switch Protection
      Unpaid Bill Dependency
    FR3: Billing & Payment
      Itemised Bill Generation
      18% GST & Dynamic Late Fee
      Multi-Mode Payment Gateway
      Transaction Receipt Generation
    FR4: Support Ticketing
      Auto-Priority Classification
      Least-Workload Agent Routing
      Mandatory Resolution Notes
      Customer Status Tracking
    FR5: Usage & CDR Processing
      Daily Network CDR Ingestion
      Visual Consumption Gauges
      80% Quota Warning Alert
      100% Quota Exhaustion Alert
    FR6: Support Services & Alerts
      Searchable FAQ Knowledgebase
      Agent Workload & Shift Roster
      Notification Dispatch 3 Retries
    FR7: AI Support Assistant
      Gemini API Integration
      Live Account Context Injection
      Custom Data Fallback Engine
```

#### FR1: Identity & Access Management
- **FR1.1 Registration**: Validates full name, unique mobile number, email format, and password length. Automatically generates a unique Customer ID (`CUST-XXXXX`) and dispatches a welcome notification.
- **FR1.2 Authentication & 5-Strike Lockout**: Allows login via email or mobile number. Tracks consecutive failed authentication attempts in the database; upon the 5th failed attempt, sets `account_status = 'Locked'`.
- **FR1.3 Session Expiration**: Monitors user inactivity on client workstations. After 15 minutes of zero user interaction (mouse movement, keyboard input, or clicks), automatically invalidates the session and prompts the user to re-authenticate.
- **FR1.4 Password Reset via OTP**: Issues a simulated one-time password (OTP) to registered contact details. Verifies the OTP, updates account status to `Active`, and validates that the new password does not match the previous password hash.
- **FR1.5 Role-Based Access Control (RBAC)**: Enforces permission boundaries across three distinct operational roles: `Customer`, `Support Agent`, and `Administrator`.

#### FR2: Service Plan Management
- **FR2.1 Plan Administration**: Authorizes administrators to create, update, and toggle active/inactive states of mobile plans. Validates non-negative monthly charges, validity durations, and data/call/SMS quotas.
- **FR2.2 Single Active Plan Rule**: Restricts each customer account to at most one active mobile service plan at any given time.
- **FR2.3 Mid-Cycle Plan Switching Protection**: Evaluates whether an active plan has remaining validity days ($days_{remaining} > 0$). If active, displays a policy warning indicating that remaining quota and days will be forfeited, and routes the subscriber through the Payment Gateway to complete upfront checkout before activating the new plan.
- **FR2.4 Unpaid Bill Guard**: Prohibits plan subscription, switching, or deactivation if any unpaid bill is pending on the customer account.

#### FR3: Billing & Payment Processing
- **FR3.1 Bill Generation**: Calculates monthly charges based on:
  $$\text{Total Amount} = \text{Plan Charge} + \text{Excess Usage Charge} + \text{Tax Amount (18\% GST)}$$
  Sets an initial status of `Unpaid` and a payment due date 15 days from creation.
- **FR3.2 Dynamic Late Fee**: Evaluates whether the current date exceeds the invoice `due_date`. For overdue unpaid bills, dynamically calculates:
  $$\text{Late Fee} = (0.05 \times \text{Total Amount}) + 50.00$$
- **FR3.3 Multi-Mode Payment Gateway**: Supports UPI (Virtual Payment Address), Credit/Debit Card (card number, expiry, CVV), and Net Banking. Records successful transactions into `payment_master` (D5) with unique transaction IDs (`TXN-XXXXXXXX`).

#### FR4: Support Ticket Management
- **FR4.1 Ticket Registration**: Allows customers to submit technical and billing inquiries under defined categories (`Billing`, `Network`, `Plan`, `Device`, `Other`). Automatically computes initial priority based on category.
- **FR4.2 Intelligent Auto-Assignment Algorithm**: Matches the ticket category against the `skill_area` of currently active and available support agents. Automatically assigns the ticket to the eligible agent possessing the lowest `open_ticket_count`. If no matching agent is available, places the ticket in a prioritized waiting queue.
- **FR4.3 Ticket Resolution**: Authorizes support agents to transition tickets through `Open` $\rightarrow$ `In Progress` $\rightarrow$ `Resolved` $\rightarrow$ `Closed`. Mandates descriptive resolution notes and automatically decrements the assigned agent's workload counter upon resolution.

#### FR5: Network Usage & CDR Ingestion
- **FR5.1 Usage Monitoring**: Exposes real-time consumption metrics for 5G data (MB/GB), voice call minutes, and SMS counts alongside percentage meters and remaining balances.
- **FR5.2 CDR Ingestion Feed**: Accepts daily Call Detail Records (CDRs) containing timestamp, customer ID, data consumption (MB), call duration (minutes), and SMS count. Evaluates excess usage over active plan limits.
- **FR5.3 Automated Threshold Alerts**:
  - Automatically emits a warning alert when cumulative billing-month usage crosses **80%** of the plan data quota.
  - Automatically emits an urgent alert when cumulative usage reaches **100%**, notifying the user of incoming excess usage tariffs.

#### FR6: Support Services & Notification Dispatch
- **FR6.1 FAQ Knowledgebase**: Provides full-text keyword search and category filtering across pre-populated telecom troubleshooting articles.
- **FR6.2 Agent Roster Management**: Admin tools to manage staff shifts (`Morning`, `Evening`, `Night`), department assignments, and skill specializations. Implements protected deactivation that prevents disabling an agent who has open tickets assigned.
- **FR6.3 Notification Retry Engine**: Logs all dispatched alerts into `notification_log` (D8). In the event of delivery failures, executes an automated 3-attempt exponential retry policy.

#### FR7: AI Support Assistant ("Aura")
- **FR7.1 Live Database Contextual Grounding**: Dynamically injects real-time plans, FAQs, and logged-in customer account data into the system instruction prompt.
- **FR7.2 Google Gemini API Integration**: Direct REST client communicating with Google Gemini models (`gemini-1.5-flash`, `gemini-2.0-flash`).
- **FR7.3 Fallback Engine**: If no API key is provided, switches to a rule-based custom knowledge engine to answer account and plan questions without interruption.

---

### 3.2 Non-Functional Requirements (NFR)

| Parameter | Specification & Implementation Target |
| :--- | :--- |
| **Security** | Salted SHA-256 password hashing; 5-strike account lockout; 15-minute inactivity session expiration; sanitized SQL queries preventing SQL injection; role-based route protection. |
| **Performance** | API endpoint response time $< 100\text{ ms}$ for standard queries; SQLite Write-Ahead Logging (WAL) mode supporting concurrent read operations; bundled frontend asset load $< 1.5\text{ s}$. |
| **Reliability** | Atomic database transactions using context managers with automatic rollback on error; 3-attempt retry policy for critical notification delivery. |
| **Maintainability** | Clean separation of concerns across route handlers, data models, database schemas, and client UI components. |
| **Usability** | Responsive design conforming to modern web standards; intuitive visual progress gauges; clean labels free of raw requirement codes. |

---

## 4. System Architecture & Structured Analysis

### 4.1 System Architectural Topology

```mermaid
graph TD
    subgraph Presentation_Tier["Presentation Tier (Client - React 19 + TypeScript)"]
        UI_Customer["Customer Dashboard\n(Usage, Bills, Tickets, Plans)"]
        UI_Agent["Support Agent Portal\n(Assigned Queue, Resolution Notes)"]
        UI_Admin["Administrator Console\n(KPIs, Staff, Feeds, Billing Runs)"]
        UI_AI["Aura AI Floating Chatbot\n(Gemini API + Context)"]
    end

    subgraph Application_Tier["Application Tier (FastAPI REST Backend)"]
        Auth_Module["Authentication & RBAC\n(Lockout, 15m Timeout, OTP)"]
        Plan_Module["Plan Subscription Engine\n(Mid-Cycle Guard, Gateway)"]
        Billing_Module["Billing & Payment Engine\n(18% GST, Late Fee, Receipts)"]
        Ticket_Module["Intelligent Routing Algorithm\n(Skill Match, Workload Balancing)"]
        Usage_Module["Usage Ingestion & Threshold Engine\n(CDRs, 80% & 100% Alerts)"]
        AI_Module["AI Context Injector & Gemini Client"]
    end

    subgraph Data_Tier["Data Tier (SQLite3 Database - WAL Mode)"]
        D1[("D1: customer_master")]
        D2[("D2: service_plan_master")]
        D3[("D3: usage_record")]
        D4[("D4: bill_master")]
        D5[("D5: payment_master")]
        D6[("D6: support_ticket")]
        D7[("D7: agent_master")]
        D8[("D8: notification_log")]
    end

    Presentation_Tier <==>|HTTP / JSON REST API| Application_Tier
    Application_Tier <==>|Structured SQL / ACID Transactions| Data_Tier
```

---

### 4.2 Data Flow Diagrams (DFDs)

#### Level 0: Context Diagram
The Level 0 Context Diagram depicts the TCSS system boundary interacting with external entities.

```mermaid
graph LR
    Customer["Customer"]
    Agent["Support Agent"]
    Admin["Administrator"]
    Gateway["Payment Gateway"]
    Feed["Network CDR Feed"]
    
    TCSS(("0.0\nTelecom Customer\nSupport System\n(TCSS)"))

    Customer -->|Registration, Login, Plan Switch, Tickets, Payments| TCSS
    TCSS -->|Invoices, Receipts, Quota Alerts, AI Responses| Customer

    Agent -->|Availability, Resolution Notes, Status Updates| TCSS
    TCSS -->|Assigned Tickets, Workload Metrics| Agent

    Admin -->|Plan Setup, Staff Roster, Bill Runs, CDR Simulation| TCSS
    TCSS -->|System KPIs, Audit Logs, Performance Stats| Admin

    TCSS -->|Transaction Requests| Gateway
    Gateway -->|Payment Status, TXN ID| TCSS

    Feed -->|Daily Call Detail Records (CDRs)| TCSS
```

---

#### Level 1: TCSS Functional Subsystems
The Level 1 DFD decomposes the system into its five principal processing units and their interactions with the data stores.

```mermaid
graph TD
    Customer["Customer"]
    Admin["Administrator"]
    Agent["Support Agent"]
    Feed["Network CDR Feed"]
    Gateway["Payment Gateway"]

    P1(("1.0\nLogin & Auth\nManagement"))
    P2(("2.0\nPlan &\nSubscription\nManagement"))
    P3(("3.0\nBilling &\nPayment\nEngine"))
    P4(("4.0\nSupport Ticket\nLifecycle &\nRouting"))
    P5(("5.0\nUsage Ingestion\n& Alert\nDispatcher"))

    D1[("D1: Customer Master")]
    D2[("D2: Service Plan Master")]
    D3[("D3: Usage Record")]
    D4[("D4: Bill Master")]
    D5[("D5: Payment Master")]
    D6[("D6: Support Ticket")]
    D7[("D7: Agent Master")]
    D8[("D8: Notification Log")]

    Customer -->|Credentials, OTP| P1
    P1 <-->|Read / Update User & Status| D1

    Customer -->|Plan Select, Forfeit Confirm| P2
    Admin -->|Plan Catalog CRUD| P2
    P2 <-->|Plan Definitions| D2
    P2 <-->|Active Plan ID| D1
    P2 -->|Subscription Notification| D8

    Customer -->|Payment Request| P3
    Admin -->|Run Monthly Billing| P3
    P3 <-->|Active Plans| D2
    P3 <-->|Excess Usage| D3
    P3 -->|Generate Invoices| D4
    P3 -->|Payment Verification| Gateway
    P3 -->|Record Transactions| D5
    P3 -->|Bill/Payment Alerts| D8

    Customer -->|Submit Support Ticket| P4
    Agent -->|Update Ticket Status & Notes| P4
    P4 <-->|Ticket Records| D6
    P4 <-->|Agent Skill & Workload| D7
    P4 -->|Ticket Alerts| D8

    Feed -->|Daily CDR Records| P5
    P5 <-->|Plan Quotas| D2
    P5 -->|Log Consumption| D3
    P5 -->|80% & 100% Threshold Alerts| D8
```

---

#### Level 2: Billing & Payment Subsystem (Decomposition of Process 3.0)

```mermaid
graph TD
    Trigger["Admin Billing Run / Due Date"] --> P31(("3.1\nCalculate Plan &\nExcess Charges"))
    D2[("D2: Service Plan Master")] --> P31
    D3[("D3: Usage Record")] --> P31
    
    P31 --> P32(("3.2\nCompute 18% GST &\nGenerate Bill Record"))
    P32 --> D4[("D4: Bill Master")]
    P32 --> D8[("D8: Notification Log")]

    Customer["Customer"] -->|Initiate Payment| P33(("3.3\nEvaluate Due Date &\nAdd Late Fee"))
    D4 --> P33
    
    P33 --> P34(("3.4\nProcess Gateway\nTransaction"))
    P34 --> Gateway["Payment Gateway"]
    Gateway -->|Success + TXN ID| P34
    
    P34 --> P35(("3.5\nUpdate Bill & Record\nPayment Master"))
    P35 --> D4
    P35 --> D5[("D5: Payment Master")]
    P35 --> D8
```

---

#### Level 2: Support Ticket Lifecycle Subsystem (Decomposition of Process 4.0)

```mermaid
graph TD
    Cust["Customer"] -->|Submit Ticket (Category, Subject, Desc)| P41(("4.1\nValidate &\nAuto-Assign Priority"))
    P41 --> P42(("4.2\nIntelligent Agent\nMatching Algorithm"))
    
    D7[("D7: Agent Master")] <-->|Filter by Skill Area & Status=Available| P42
    
    P42 -->|Match Found: Lowest Workload| P43(("4.3\nAssign Agent &\nIncrement Open Count"))
    P42 -->|No Active Agent Available| P44(("4.4\nMark Status='Waiting'\nin Queue"))
    
    P43 --> D6[("D6: Support Ticket")]
    P43 --> D7
    P44 --> D6
    
    Agent["Assigned Support Agent"] -->|Update Status + Resolution Notes| P45(("4.5\nResolve Ticket &\nDecrement Workload"))
    P45 --> D6
    P45 --> D7
    P45 --> D8[("D8: Notification Log")]
```

---

## 5. Database Design & Data Dictionary

### 5.1 Entity-Relationship (ER) Modeling

```mermaid
erDiagram
    CUSTOMER_MASTER ||--o{ BILL_MASTER : "receives"
    CUSTOMER_MASTER ||--o{ USAGE_RECORD : "generates"
    CUSTOMER_MASTER ||--o{ SUPPORT_TICKET : "raises"
    CUSTOMER_MASTER ||--o{ NOTIFICATION_LOG : "receives"
    CUSTOMER_MASTER }o--|| SERVICE_PLAN_MASTER : "subscribes to"

    BILL_MASTER ||--o{ PAYMENT_MASTER : "settled by"
    CUSTOMER_MASTER ||--o{ PAYMENT_MASTER : "pays"

    AGENT_MASTER ||--o{ SUPPORT_TICKET : "assigned to"
    SERVICE_PLAN_MASTER ||--o{ USAGE_RECORD : "limits"

    CUSTOMER_MASTER {
        text customer_id PK
        text name
        text phone_no UK
        text email UK
        text password_hash
        text role
        text account_status
        integer failed_login_count
        text active_plan_id FK
        text plan_subscribed_date
        text last_updated
    }

    SERVICE_PLAN_MASTER {
        text plan_id PK
        text plan_name UK
        real monthly_charge
        real data_limit_gb
        integer call_minutes
        integer sms_limit
        integer validity_days
        text plan_status
    }

    USAGE_RECORD {
        text usage_id PK
        text customer_id FK
        text plan_id FK
        text usage_date
        real data_mb
        integer call_minutes
        integer sms_count
        real excess_data_mb
        integer excess_minutes
        integer excess_sms
    }

    BILL_MASTER {
        text bill_id PK
        text customer_id FK
        text billing_month
        real plan_charge
        real excess_charge
        real tax_amount
        real late_fee
        real total_amount
        text due_date
        text payment_status
        text paid_date
    }

    PAYMENT_MASTER {
        text payment_id PK
        text bill_id FK
        text customer_id FK
        real amount
        text payment_mode
        text transaction_id UK
        text payment_status
        text payment_date
    }

    SUPPORT_TICKET {
        text ticket_id PK
        text customer_id FK
        text category
        text subject
        text description
        text priority
        text status
        text agent_id FK
        text resolution_notes
        text created_time
        text resolved_time
    }

    AGENT_MASTER {
        text agent_id PK
        text name
        text department
        text skill_area
        text phone_no UK
        text email UK
        text shift
        text availability_status
        integer open_ticket_count
    }

    NOTIFICATION_LOG {
        text notification_id PK
        text customer_id FK
        text alert_type
        text message_text
        text channel
        text sent_time
        text delivery_status
        integer retry_count
        integer is_read
    }
```

---

### 5.2 Relational Schema & Data Stores (D1 through D8)

#### D1: Customer Master (`customer_master`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `customer_id` | TEXT | PRIMARY KEY | Unique identifier (`CUST-XXXXX`). |
| `name` | TEXT | NOT NULL | Customer full legal name. |
| `phone_no` | TEXT | UNIQUE, NOT NULL | 10-digit mobile number. |
| `email` | TEXT | UNIQUE, NOT NULL | Customer email address. |
| `password_hash` | TEXT | NOT NULL | Salted SHA-256 hash. |
| `role` | TEXT | NOT NULL, DEFAULT 'Customer' | RBAC role: Customer, Support Agent, Administrator. |
| `account_status` | TEXT | DEFAULT 'Active' | Account state: Active, Inactive, Locked. |
| `failed_login_count` | INTEGER | DEFAULT 0 | Counter for 5-strike lockout tracking. |
| `active_plan_id` | TEXT | NULLABLE | Foreign key referencing `service_plan_master`. |
| `plan_subscribed_date`| TEXT | NULLABLE | Timestamp of current plan activation. |
| `last_updated` | TEXT | NOT NULL | Timestamp of last record mutation. |

#### D2: Service Plan Master (`service_plan_master`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `plan_id` | TEXT | PRIMARY KEY | Unique plan identifier (`PLAN-XXX`). |
| `plan_name` | TEXT | UNIQUE, NOT NULL | Marketing designation of plan. |
| `monthly_charge` | REAL | NOT NULL | Base plan tariff in INR. |
| `data_limit_gb` | REAL | NOT NULL | High-speed 5G quota in Gigabytes. |
| `call_minutes` | INTEGER | NOT NULL | Local & National voice minutes. |
| `sms_limit` | INTEGER | NOT NULL | Outgoing National SMS quota. |
| `validity_days` | INTEGER | NOT NULL | Cycle duration in calendar days. |
| `plan_status` | TEXT | DEFAULT 'Active' | Plan availability: Active, Inactive. |

#### D3: Usage Record (`usage_record`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `usage_id` | TEXT | PRIMARY KEY | CDR transaction identifier (`USG-XXXXXX`). |
| `customer_id` | TEXT | NOT NULL, FK | Reference to `customer_master`. |
| `plan_id` | TEXT | NULLABLE | Active plan on date of session. |
| `usage_date` | TEXT | NOT NULL | Date of network session (`YYYY-MM-DD`). |
| `data_mb` | REAL | DEFAULT 0 | High-speed data consumed in Megabytes. |
| `call_minutes` | INTEGER | DEFAULT 0 | Voice duration consumed in minutes. |
| `sms_count` | INTEGER | DEFAULT 0 | SMS count transmitted. |
| `excess_data_mb` | REAL | DEFAULT 0 | Data consumption exceeding plan quota. |
| `excess_minutes` | INTEGER | DEFAULT 0 | Calling duration exceeding plan quota. |
| `excess_sms` | INTEGER | DEFAULT 0 | SMS transmitted exceeding plan quota. |

#### D4: Bill Master (`bill_master`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `bill_id` | TEXT | PRIMARY KEY | Invoice number (`BILL-XXXXXX`). |
| `customer_id` | TEXT | NOT NULL, FK | Customer billed. |
| `billing_month` | TEXT | NOT NULL | Billing period (e.g., `2026-11`). |
| `plan_charge` | REAL | NOT NULL | Base plan charge. |
| `excess_charge` | REAL | NOT NULL | Additional charges for excess usage. |
| `tax_amount` | REAL | NOT NULL | Telecom statutory tax (18% GST). |
| `late_fee` | REAL | DEFAULT 0 | Dynamic late fee applied past due date. |
| `total_amount` | REAL | NOT NULL | Payable amount: Base + Excess + GST + Late. |
| `due_date` | TEXT | NOT NULL | Expiry date of invoice (`YYYY-MM-DD`). |
| `payment_status` | TEXT | DEFAULT 'Unpaid' | Invoice state: Unpaid, Paid. |
| `paid_date` | TEXT | NULLABLE | Timestamp of transaction settlement. |

#### D5: Payment Master (`payment_master`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `payment_id` | TEXT | PRIMARY KEY | Payment receipt identifier (`PAY-XXXXXXXX`). |
| `bill_id` | TEXT | NOT NULL, FK | Invoice settled. |
| `customer_id` | TEXT | NOT NULL, FK | Submitting customer. |
| `amount` | REAL | NOT NULL | Settled amount in INR. |
| `payment_mode` | TEXT | NOT NULL | Gateway channel: UPI, Card, Net Banking. |
| `transaction_id` | TEXT | UNIQUE, NOT NULL | Gateway transaction reference (`TXN-XXXXXXXX`). |
| `payment_status` | TEXT | NOT NULL | Settlement state: Success, Failed. |
| `payment_date` | TEXT | NOT NULL | Timestamp of gateway execution. |

#### D6: Support Ticket (`support_ticket`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `ticket_id` | TEXT | PRIMARY KEY | Service request ticket (`TCK-XXXXXX`). |
| `customer_id` | TEXT | NOT NULL, FK | Ticket originator. |
| `category` | TEXT | NOT NULL | Classification: Billing, Network, Plan, Device, Other. |
| `subject` | TEXT | NOT NULL | Issue summary. |
| `description` | TEXT | NOT NULL | Detailed diagnostic narrative. |
| `priority` | TEXT | NOT NULL | Priority level: High, Medium, Low. |
| `status` | TEXT | DEFAULT 'Open' | State: Open, In Progress, Resolved, Closed, Waiting. |
| `agent_id` | TEXT | NULLABLE, FK | Assigned engineer from `agent_master`. |
| `resolution_notes`| TEXT | DEFAULT '' | Remediation remarks recorded by agent. |
| `created_time` | TEXT | NOT NULL | Submission timestamp. |
| `resolved_time` | TEXT | NULLABLE | Resolution timestamp. |

#### D7: Agent Master (`agent_master`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `agent_id` | TEXT | PRIMARY KEY | Staff identifier (`AGT-XXX`). |
| `name` | TEXT | NOT NULL | Support engineer full name. |
| `department` | TEXT | NOT NULL | Organizational unit (e.g. NOC Operations). |
| `skill_area` | TEXT | NOT NULL | Specialization: Billing, Network, Plan, Device, Other. |
| `phone_no` | TEXT | UNIQUE, NOT NULL | Official contact number. |
| `email` | TEXT | UNIQUE, NOT NULL | Official corporate email. |
| `shift` | TEXT | NOT NULL | Operating shift: Morning, Evening, Night. |
| `availability_status`| TEXT | DEFAULT 'Available' | Availability: Available, Busy, Offline. |
| `open_ticket_count` | INTEGER | DEFAULT 0 | Active workload counter. |

#### D8: Notification Log (`notification_log`)
| Column Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `notification_id`| TEXT | PRIMARY KEY | Alert record identifier (`NOTIF-XXXXXX`). |
| `customer_id` | TEXT | NOT NULL, FK | Target recipient. |
| `alert_type` | TEXT | NOT NULL | Event: Registration, Subscription, Bill, Usage 80%, etc. |
| `message_text` | TEXT | NOT NULL | Alert body. |
| `channel` | TEXT | DEFAULT 'Both' | Dispatch channel: SMS, Email, Both. |
| `sent_time` | TEXT | NOT NULL | Timestamp of dispatch. |
| `delivery_status`| TEXT | DEFAULT 'Delivered' | Status: Delivered, Failed. |
| `retry_count` | INTEGER | DEFAULT 0 | Transmission retry attempts (max 3). |
| `is_read` | INTEGER | DEFAULT 0 | Read flag: 0 (Unread), 1 (Read). |

---

## 6. Core Algorithms & Business Logic

### 6.1 Intelligent Ticket Auto-Assignment Algorithm

The auto-assignment algorithm optimizes support queue management by dynamically routing service requests based on engineer specialization and current workload.

```mermaid
flowchart TD
    Start(["Ticket Raised by Customer"]) --> Extract["Extract Ticket Category & Priority"]
    Extract --> Query["Query active agents WHERE skill_area = category AND availability_status = 'Available'"]
    Query --> Check{"Eligible Agents Found?"}
    
    Check -- Yes --> Sort["Sort eligible agents ASCENDING by open_ticket_count"]
    Sort --> Pick["Select top agent (Agent_min)"]
    Pick --> Assign["Set ticket.agent_id = Agent_min.agent_id\nSet ticket.status = 'Open'"]
    Assign --> Increment["Increment Agent_min.open_ticket_count by 1"]
    Increment --> Notify["Dispatch Notification to Customer & Agent"]
    Notify --> End(["Assignment Complete"])

    Check -- No --> Queue["Set ticket.agent_id = NULL\nSet ticket.status = 'Waiting'"]
    Queue --> QueueAlert["Flag in Supervisor Priority Queue"]
    QueueAlert --> End
```

---

### 6.2 CDR Usage Ingestion & Threshold Alert Engine

```mermaid
flowchart TD
    CDR(["Network Ingestion Feed: Daily CDR Received"]) --> FetchPlan["Fetch Active Plan Quotas (data_limit_gb)"]
    FetchPlan --> SumUsage["Compute Cumulative Month Data: SUM(data_mb)"]
    SumUsage --> CalcRatio["data_ratio = Cumulative_Data / Plan_Limit_MB"]
    
    CalcRatio --> Check100{"data_ratio >= 1.0 (100%)?"}
    Check100 -- Yes --> Alert100["Dispatch 'Usage Limit (100%)' Alert\nNotify excess tariffs apply"]
    Alert100 --> CalcExcess["excess_data_mb = Cumulative_Data - Plan_Limit_MB\nRecord in usage_record"]
    
    Check100 -- No --> Check80{"data_ratio >= 0.8 (80%)?"}
    Check80 -- Yes --> Alert80["Dispatch 'Usage Limit (80%)' Notice\nState remaining MBs"]
    Alert80 --> StandardRec["excess_data_mb = 0\nRecord in usage_record"]
    
    Check80 -- No --> StandardRec
    CalcExcess --> Persist["Commit Transaction to D3 & D8"]
    StandardRec --> Persist
    Persist --> Complete(["Ingestion Complete"])
```

---

### 6.3 Mid-Cycle Plan Switching & Payment Gateway Verification

To safeguard subscribers against accidental forfeiture of paid services, the system enforces a strict mid-cycle protection workflow:

1. **Active Cycle Evaluation**:
   $$\text{Days Elapsed} = \text{Current Date} - \text{Subscription Date}$$
   $$\text{Days Remaining} = \max(0,\; \text{Plan Validity Days} - \text{Days Elapsed})$$
2. **Pending Unpaid Bill Verification**: If $\text{COUNT}(\text{Unpaid Bills}) > 0$, immediately rejects the plan change with an `HTTP 400` error: *"Unpaid bill pending: Please clear pending dues before changing plans."*
3. **Mid-Cycle Warning Interception**: If $\text{Days Remaining} > 0$ and the customer has not confirmed forfeiture, presents a confirmation dialog displaying current remaining days and policy consequences.
4. **Upfront Payment Gateway Verification**:
   - Computes total payable:
     $$\text{Total Payable} = \text{Plan Charge} + (\text{Plan Charge} \times 0.18)$$
   - Customer completes checkout via UPI, Card, or Net Banking.
   - Upon payment authorization, generates an invoice in `bill_master` with status `Paid`, inserts a transaction in `payment_master`, updates `active_plan_id` in `customer_master`, and resets `plan_subscribed_date = now()`.

---

### 6.4 Security: 5-Strike Lockout & 15-Minute Inactivity Session Timeout

1. **5-Strike Account Lockout Policy**:
   - On each failed login attempt, increments `failed_login_count` and commits to `customer_master`.
   - If `failed_login_count >= 5`, transitions `account_status = 'Locked'`. Subsequent attempts return `HTTP 403 Forbidden`: *"Account is locked after 5 failed login attempts. Please reset your password."*
   - Successful authentication or OTP-based password reset resets `failed_login_count = 0`.
2. **15-Minute Client Inactivity Tracking**:
   - An event listener tracks user interactions (`mousemove`, `keydown`, `click`, `scroll`).
   - If 15 minutes elapse without interaction, the system automatically terminates the active session token, displays a session expiration alert, and redirects to the login screen.

---

## 7. AI Customer Support Agent Integration

### 7.1 Google Gemini Integration & Custom Grounding
The application incorporates an AI agent named **Aura**, designed to reduce human agent overhead by handling tier-1 inquiries. Aura interfaces with Google Gemini (`gemini-1.5-flash` and `gemini-2.0-flash`) via direct asynchronous REST calls.

### 7.2 Context Injection Pipeline
Before querying the Gemini model, the backend gathers relevant contextual data from the database and structures it into the system prompt:
1. **Catalog Context**: Complete list of active service plans from `service_plan_master` (charges, quotas, validity).
2. **Knowledgebase Context**: The top 20 FAQ troubleshooting records from `faq_articles`.
3. **Customer State Context** (if authenticated): Live remaining days, consumed data GBs, voice minutes, pending unpaid bills, and open support tickets.

```
+-------------------------------------------------------------+
| System Instruction Prompt                                   |
| - Persona: Aura (Telecom AI Support Assistant)              |
| - Author Credit: Soudish Laha         |
| - Grounding Data: [Plans Catalog, FAQs, Live Account State] |
+-------------------------------------------------------------+
                               │
                               ▼
+-------------------------------------------------------------+
| Conversation History (Last 6 turns) + Current User Query    |
+-------------------------------------------------------------+
                               │
                               ▼
+-------------------------------------------------------------+
| Google Gemini API (gemini-1.5-flash)                        |
+-------------------------------------------------------------+
```

### 7.3 Dual-Engine Fallback Architecture
To guarantee uninterrupted operation even in offline or unauthenticated environments, the backend includes an internal **Custom Telecom Knowledge Engine**. If an external Gemini API key is absent or network-restricted, this rule-based engine evaluates customer queries against live database state and returns structured responses with exact account metrics and plan recommendations.

---

## 8. Testing, Verification & Quality Assurance

### 8.1 Automated Test Suite Structure
The testing harness (`backend/test_api.py`) utilizes `starlette.testclient.TestClient` to execute end-to-end integration tests across all endpoints and business rules.

### 8.2 Comprehensive Test Execution Matrix (16 Cases)

| Test ID | Module Tested | Test Objective | Input / Condition | Expected Result | Actual Result | Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-01** | Health Check | Verify backend availability | `GET /api/health` | Status 200, system metadata returned | Status 200 OK | **PASS** |
| **TC-02** | Authentication | Verify administrator login | Valid admin credentials | Status 200, JWT token returned | Status 200 OK | **PASS** |
| **TC-03** | Authentication | Verify customer login | Valid customer credentials | Status 200, Customer ID returned | Status 200 OK | **PASS** |
| **TC-04** | Authentication | Verify support agent login | Valid agent credentials | Status 200, Agent token returned | Status 200 OK | **PASS** |
| **TC-05** | User Registration | Customer onboarding | Name, Phone, Email, Password | `CUST-XXXXX` created, welcome alert logged | ID created, alert logged | **PASS** |
| **TC-06** | Security | 5-Strike Account Lockout | 5 consecutive invalid passwords | Account status set to `Locked`, HTTP 403 | Account locked, HTTP 403 | **PASS** |
| **TC-07** | Security | Password Reset via OTP | OTP validation + new password | Status `Active`, lockout reset, password updated | Password updated successfully | **PASS** |
| **TC-08** | Plan Management | Admin Plan CRUD | Add plan with charge, data, validity | Plan added with generated `PLAN-ID` | Plan added to catalog | **PASS** |
| **TC-09** | Plan Management | Single active plan rule | Subscribe customer to plan twice | First succeeds; second returns HTTP 400 | Second attempt blocked | **PASS** |
| **TC-10** | Usage Tracking | 80% Threshold Alert | Ingest CDR crossing 80% quota | Usage recorded, 80% alert in notification log | 80% alert dispatched | **PASS** |
| **TC-11** | Billing Engine | Itemised Bill Generation | Execute billing run | Total = Plan + Excess + 18% GST (₹706.82) | Exact ₹706.82 invoice generated | **PASS** |
| **TC-12** | Plan Protection | Block plan change on unpaid bill | Change plan while bill is unpaid | Blocked with HTTP 400: "Unpaid bill pending" | Plan change rejected | **PASS** |
| **TC-13** | Payment Gateway | Settle invoice via UPI | Submit bill payment ₹706.82 | Bill marked `Paid`, transaction ID generated | Paid, TXN ID issued | **PASS** |
| **TC-14** | Ticket System | Intelligent auto-assignment | Raise ticket under `Network` | Auto-routed to least busy Network agent | Assigned to AGT-202 | **PASS** |
| **TC-15** | Staff Protection | Prevent deleting agent with tickets | Attempt to deactivate AGT-201 | Blocked with HTTP 400: "Agent has open tickets" | Deactivation blocked | **PASS** |
| **TC-16** | Notification | 3-Attempt retry mechanism | Simulate failed alert delivery | Re-dispatch alert; verify retry tracking | Retry logged & delivered | **PASS** |

---

## 9. User Interface & Subsystem Walkthrough

### 9.1 Customer Portal (`/customer`)
- **Dashboard Overview**: Displays customer identity, active plan badge, live 5G data consumption meter, remaining calling minutes, and active support tickets.
- **Service Plans Catalog**: Presents mobile plan cards with pricing, quotas, and validity. Integrates the **Mid-Cycle Plan Change Protection Modal** and direct checkout flow.
- **Usage Monitoring**: Features visual gauges with color-coded warning states (Green $<80\%$, Amber $80\text{--}99\%$, Red $100\%$) and date range filters.
- **Bills & Payments**: Lists billing history with itemised tax breakdowns, dynamic late fees, and the interactive **Payment Gateway Modal**.
- **Support Tickets**: Form to raise categorized inquiries, paired with a live ticket tracking timeline.
- **FAQ Knowledgebase**: Live search bar with category pills.

### 9.2 Support Agent Portal (`/agent`)
- **Shift & Workload Status**: Displays agent operational shift, department, and active ticket count.
- **Availability Switch**: One-click toggling between `Available`, `Busy`, and `Offline`.
- **Specialized Ticket Queue**: Displays tickets routed to the agent based on skill-set matching.
- **Resolution Desk**: Modal to update status (`In Progress` $\rightarrow$ `Resolved`) with mandatory remediation notes.

### 9.3 Administrator Portal (`/admin`)
- **Executive KPI Grid**: Displays counters for active subscribers, total revenue, open tickets, available agents, and unpaid invoices.
- **Plan Administration**: Management table to create, edit, or toggle plan availability.
- **Agent Staff Roster**: Directory to manage support personnel, shifts, and departmental assignments.
- **Network CDR Simulator**: Interface to simulate daily network feed imports and test threshold alert dispatches.
- **Batch Billing Run**: Utility to trigger monthly billing calculations across all active subscriptions.
- **Notification Audit Log**: System-wide log with an interactive retry trigger for failed alert dispatches.

---

## 10. Deployment & Operations

### 10.1 Dual-Process Local Launcher (`run_all.bat`)
For local demonstration and evaluation, the project includes an automated Windows batch launcher:
```bat
@echo off
echo Starting Telecom Customer Support System...
start "Backend" cmd /k "cd backend && python main.py"
start "Frontend" cmd /k "cd frontend && npm run dev"
```
- **Backend API**: `http://127.0.0.1:8000` (Swagger UI at `/docs`)
- **Frontend App**: `http://localhost:5173`

### 10.2 Production Cloud Deployment
The repository is structured for zero-configuration cloud hosting on platforms such as **Render**:
- **Build Command**:
  ```bash
  cd frontend && npm install && npm run build && cd ../backend && pip install -r requirements.txt
  ```
- **Start Command**:
  ```bash
  cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
  ```
Because FastAPI mounts `frontend/dist` statically at `/`, the entire full-stack application (client UI, REST API, SQLite database) operates seamlessly under a single public domain.

---

## 11. Conclusion & Future Scope

### 11.1 Conclusion
The Telecom Customer Support System successfully implements all functional and architectural specifications mandated in the course curriculum. By combining a high-performance Python FastAPI backend, a transactional SQLite database in WAL mode, a modern React TypeScript frontend, and the Google Gemini API, the platform resolves key telecom operational challenges: workload-balanced ticket routing, automated consumption monitoring, protected mid-cycle plan switching, and reliable payment processing.

### 11.2 Future Scope
1. **Real-time WebSockets**: Upgrade support ticket tracking from polling to full-duplex WebSocket channels for instant agent-customer messaging.
2. **Payment Gateway Webhooks**: Integrate live Razorpay/Stripe webhook endpoints with cryptographic signature verification.
3. **Multi-Language Support**: Utilize Gemini translation capabilities to provide automated multilingual support across regional languages.

---

## 12. References
1. Pressman, R. S., & Maxim, B. R. *Software Engineering: A Practitioner's Approach*. 9th Edition, McGraw-Hill Education, 2020.
2. Sommerville, I. *Software Engineering*. 10th Edition, Pearson, 2016.
3. FastAPI Documentation: High-performance Python Web Framework. [https://fastapi.tiangolo.com](https://fastapi.tiangolo.com)
4. React Documentation: Declarative Component Architecture. [https://react.dev](https://react.dev)
5. Google Gemini API Documentation: Generative AI for Developers. [https://ai.google.dev](https://ai.google.dev)
6. SQLite Documentation: Write-Ahead Logging & Concurrency. [https://www.sqlite.org/wal.html](https://www.sqlite.org/wal.html)

---
*End of Report • Submitted by Soudish Laha *
