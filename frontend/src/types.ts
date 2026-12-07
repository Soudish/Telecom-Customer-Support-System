export type UserRole = 'Customer' | 'Support Agent' | 'Administrator';

export interface User {
  customer_id: string;
  name: string;
  email: string;
  phone_no: string;
  role: UserRole;
  address?: string;
  account_status: 'Active' | 'Inactive' | 'Locked';
  active_plan_id?: string;
  plan_name?: string;
  plan_subscribed_date?: string;
  notification_preference?: 'Both' | 'Email' | 'SMS';
}

export interface ServicePlan {
  plan_id: string;
  plan_name: string;
  monthly_charge: number;
  data_limit_gb: number;
  call_minutes: number;
  sms_limit: number;
  validity_days: number;
  plan_status: 'Active' | 'Inactive';
}

export interface UsageRecord {
  usage_id: string;
  customer_id: string;
  plan_id: string;
  usage_date: string;
  data_mb: number;
  call_minutes: number;
  sms_count: number;
  excess_data_mb: number;
  excess_minutes: number;
  excess_sms: number;
}

export interface UsageSummary {
  customer_id: string;
  has_plan: boolean;
  plan_name: string;
  records_count: number;
  usage_totals: {
    data_mb: number;
    data_gb: number;
    call_minutes: number;
    sms_count: number;
    excess_data_mb: number;
    excess_calls: number;
    excess_sms: number;
  };
  plan_limits: {
    data_limit_mb: number;
    data_limit_gb: number;
    call_limit_minutes: number;
    sms_limit: number;
  };
  remaining_balance: {
    data_mb: number;
    data_gb: number;
    call_minutes: number;
    sms: number;
  };
  percentage_used: {
    data: number;
    calls: number;
    sms: number;
  };
  daily_records: UsageRecord[];
}

export interface Bill {
  bill_id: string;
  customer_id: string;
  billing_month: string;
  plan_charge: number;
  excess_charge: number;
  tax_amount: number;
  late_fee: number;
  total_amount: number;
  due_date: string;
  payment_status: 'Unpaid' | 'Paid';
  paid_date?: string;
  is_overdue?: boolean;
  calculated_late_fee?: number;
  payable_amount?: number;
}

export interface PaymentReceipt {
  payment_id: string;
  bill_id: string;
  customer_id: string;
  amount: number;
  payment_mode: 'UPI' | 'Card' | 'Net Banking';
  transaction_id: string;
  payment_status: string;
  payment_date: string;
  billing_month?: string;
}

export interface SupportTicket {
  ticket_id: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  category: 'Billing' | 'Network' | 'Plan' | 'Device' | 'Other';
  subject: string;
  description: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed' | 'Waiting';
  agent_id?: string;
  agent_name?: string;
  agent_department?: string;
  is_assigned?: number | boolean;
  is_escalated?: number | boolean;
  customer_followup?: string;
  escalated_time?: string;
  resolution_notes: string;
  created_time: string;
  assigned_time?: string;
  resolved_time?: string;
  last_updated: string;
}

export interface SupportAgent {
  agent_id: string;
  name: string;
  department: string;
  skill_area: 'Billing' | 'Network' | 'Plan' | 'Device' | 'Other';
  phone_no: string;
  email: string;
  shift: 'Morning' | 'Evening' | 'Night';
  availability_status: 'Available' | 'Busy' | 'Offline';
  open_ticket_count: number;
}

export interface NotificationLog {
  notification_id: string;
  customer_id: string;
  customer_name?: string;
  alert_type: string;
  message_text: string;
  channel: 'Email' | 'SMS' | 'Both';
  sent_time: string;
  delivery_status: 'Delivered' | 'Retrying' | 'Failed';
  retry_count: number;
  is_read: number;
}

export interface FAQArticle {
  faq_id: string;
  category: string;
  question: string;
  answer: string;
}
