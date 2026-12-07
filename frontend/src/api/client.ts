import {
  User,
  ServicePlan,
  UsageSummary,
  Bill,
  PaymentReceipt,
  SupportTicket,
  SupportAgent,
  NotificationLog,
  FAQArticle
} from '../types';

const API_BASE = '/api';

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('telecom_token');
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${endpoint}`;
  const headers = { ...getAuthHeaders(), ...options.headers };

  const response = await fetch(url, { ...options, headers });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || data.message || 'An error occurred during API request');
  }

  return data as T;
}

export const api = {
  // --- Auth ---
  register: (payload: {
    name: string;
    phone_no: string;
    email: string;
    password: string;
    confirm_password: string;
    role: string;
    department?: string;
    skill_area?: string;
    shift?: string;
  }) =>
    request<{ message: string; customer_id: string; verification_code: string; name: string; email: string; role: string }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  login: (payload: { user_id: string; password: string }) =>
    request<{ message: string; token: string; user: User }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  passwordResetRequest: (identifier: string) =>
    request<{ message: string; otp_demo_helper: string; identifier: string }>(
      '/auth/password-reset-request',
      { method: 'POST', body: JSON.stringify({ identifier }) }
    ),

  passwordResetConfirm: (payload: { identifier: string; otp: string; new_password: string }) =>
    request<{ message: string }>(
      '/auth/password-reset-confirm',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  logout: () =>
    request<{ message: string }>('/auth/logout', { method: 'POST' }),

  getCurrentUser: () =>
    request<User>('/auth/me'),

  // --- Plans ---
  listPlans: (includeInactive = false) =>
    request<ServicePlan[]>(`/plans?include_inactive=${includeInactive}`),

  createPlan: (payload: any) =>
    request<{ message: string; plan_id: string }>('/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePlan: (planId: string, payload: any) =>
    request<{ message: string; plan_id: string }>(`/plans/${planId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  togglePlanStatus: (planId: string) =>
    request<{ message: string; plan_id: string; plan_status: string }>(
      `/plans/${planId}/toggle-status`,
      { method: 'PATCH' }
    ),

  subscribePlan: (customerId: string, planId: string) =>
    request<{ message: string; plan_id: string; plan_name: string; start_date: string; status: string }>(
      '/plans/subscribe',
      { method: 'POST', body: JSON.stringify({ customer_id: customerId, plan_id: planId }) }
    ),

  changePlan: (payload: { customer_id: string; new_plan_id?: string; deactivate?: boolean; forfeit_existing_plan?: boolean }) =>
    request<{ message: string; new_plan_id?: string; plan_name?: string; effective_date: string; status: string }>(
      '/plans/change',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getPlanStatus: (customerId: string) =>
    request<{
      customer_id: string;
      has_active_plan: boolean;
      active_plan: ServicePlan | null;
      plan_subscribed_date: string | null;
      days_elapsed: number;
      days_remaining: number;
      expiry_date: string | null;
      is_mid_cycle: boolean;
      has_unpaid_bills: boolean;
      unpaid_bills_count: number;
    }>(`/plans/status/${customerId}`),

  checkoutPlan: (payload: {
    customer_id: string;
    plan_id: string;
    payment_mode: 'UPI' | 'Card' | 'Net Banking';
    amount: number;
    upi_id?: string;
    card_number?: string;
    card_expiry?: string;
    card_cvv?: string;
    bank_name?: string;
    simulate_failure?: boolean;
    forfeit_existing_plan?: boolean;
  }) =>
    request<{
      message: string;
      plan_id: string;
      plan_name: string;
      validity_days: number;
      amount: number;
      payment_mode: string;
      transaction_id: string;
      payment_id: string;
      bill_id: string;
      billing_month: string;
      payment_date: string;
      is_switching: boolean;
      status: string;
    }>('/plans/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Billing & Payments ---
  generateBill: (payload: { customer_id: string; billing_month: string; excess_data_mb?: number; excess_minutes?: number; excess_sms?: number }) =>
    request<Bill>('/billing/generate', { method: 'POST', body: JSON.stringify(payload) }),

  getCustomerBills: (customerId: string, month?: string) =>
    request<Bill[]>(`/billing/customer/${customerId}${month ? `?billing_month=${month}` : ''}`),

  getItemizedBill: (billId: string) =>
    request<{ bill: any; is_overdue: boolean; late_fee: number; payable_amount: number; payment_details: any }>(
      `/billing/itemized/${billId}`
    ),

  payBill: (payload: any) =>
    request<{ message: string; bill_status: string; payment_id: string; transaction_id: string; amount: number; payment_mode: string; payment_date: string; receipt: any }>(
      '/billing/pay',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getCustomerPayments: (customerId: string) =>
    request<PaymentReceipt[]>(`/billing/payments/customer/${customerId}`),

  // --- Razorpay Test Payment Gateway ---
  getRazorpayConfig: () =>
    request<{ configured: boolean; mode: 'razorpay' | 'sandbox' }>(
      '/payments/razorpay/config'
    ),

  createRazorpayOrder: (payload: {
    payment_type: 'bill' | 'plan';
    customer_id: string;
    bill_id?: string;
    plan_id?: string;
    forfeit_existing_plan?: boolean;
  }) =>
    request<{
      mode: 'razorpay' | 'sandbox';
      key_id: string;
      order_id: string;
      amount: number;
      amount_paise: number;
      currency: string;
      description: string;
      customer: { name: string; email: string; contact: string };
    }>('/payments/razorpay/create-order', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyRazorpayPayment: (payload: {
    payment_type: 'bill' | 'plan';
    customer_id: string;
    bill_id?: string;
    plan_id?: string;
    forfeit_existing_plan?: boolean;
    payment_mode: 'UPI' | 'Card' | 'Net Banking' | 'Razorpay';
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature?: string;
    simulate_failure?: boolean;
  }) =>
    request<any>('/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Support Tickets ---
  raiseTicket: (payload: { customer_id: string; category: string; subject: string; description: string }) =>
    request<{ message: string; ticket_id: string; priority: string; status: string; assigned_agent?: string }>(
      '/tickets',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateTicketStatus: (payload: { ticket_id: string; agent_id: string; new_status: string; resolution_notes: string }) =>
    request<{ message: string; ticket_id: string; status: string; resolution_notes: string; agent_availability?: string | null }>(
      '/tickets/status',
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  escalateTicket: (ticketId: string, payload: { customer_id: string; followup_note: string }) =>
    request<{
      message: string;
      ticket_id: string;
      priority: string;
      is_escalated: boolean;
      status: string;
      is_assigned: boolean;
      customer_followup: string;
      escalated_time: string;
    }>(`/tickets/${ticketId}/escalate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCustomerTickets: (customerId: string, ticketId?: string) =>
    request<SupportTicket[]>(`/tickets/customer/${customerId}${ticketId ? `?ticket_id=${ticketId}` : ''}`),

  getAgentTickets: (agentId: string) =>
    request<SupportTicket[]>(`/tickets/agent/${agentId}`),

  getAllTickets: () =>
    request<SupportTicket[]>('/tickets/all'),

  // --- Usage Management ---
  getUsageSummary: (customerId: string, fromDate?: string, toDate?: string) => {
    let q = '';
    const params = [];
    if (fromDate) params.push(`from_date=${fromDate}`);
    if (toDate) params.push(`to_date=${toDate}`);
    if (params.length) q = `?${params.join('&')}`;
    return request<UsageSummary>(`/usage/summary/${customerId}${q}`);
  },

  importUsageRecord: (payload: { customer_id: string; plan_id?: string; date: string; data_mb: number; call_minutes: number; sms_count: number }) =>
    request<any>('/usage/import', { method: 'POST', body: JSON.stringify(payload) }),

  // --- Agent Management (Admin) ---
  listAgents: (skill?: string, availability?: string) => {
    const params = [];
    if (skill) params.push(`skill=${skill}`);
    if (availability) params.push(`availability=${availability}`);
    const q = params.length ? `?${params.join('&')}` : '';
    return request<SupportAgent[]>(`/agents${q}`);
  },

  createAgent: (payload: any) =>
    request<{ message: string; agent_id: string }>('/agents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgent: (agentId: string, payload: any) =>
    request<{ message: string; agent_id: string }>(`/agents/${agentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  setAgentAvailability: (agentId: string, status: string) =>
    request<{ message: string; agent_id: string; availability_status: string }>(
      `/agents/${agentId}/availability?status_val=${status}`,
      { method: 'PATCH' }
    ),

  deactivateAgent: (agentId: string) =>
    request<{ message: string; agent_id: string }>(`/agents/${agentId}`, {
      method: 'DELETE',
    }),

  // --- Notifications & Alerts ---
  getCustomerNotifications: (customerId: string) =>
    request<NotificationLog[]>(`/notifications/customer/${customerId}`),

  getNotificationAuditLog: () =>
    request<NotificationLog[]>('/notifications/audit-log'),

  retryNotification: (notificationId: string) =>
    request<{ message: string; details: any }>(`/notifications/retry/${notificationId}`, {
      method: 'POST',
    }),

  markNotificationsRead: (customerId: string) =>
    request<{ message: string }>(`/notifications/mark-all-read/${customerId}`, {
      method: 'PATCH',
    }),

  // --- FAQs ---
  searchFAQs: (keyword?: string, category?: string) => {
    const params = [];
    if (keyword) params.push(`keyword=${encodeURIComponent(keyword)}`);
    if (category) params.push(`category=${encodeURIComponent(category)}`);
    const q = params.length ? `?${params.join('&')}` : '';
    return request<FAQArticle[]>(`/faqs${q}`);
  },

  getFAQCategories: () =>
    request<string[]>('/faqs/categories'),

  // --- Admin Stats ---
  getAdminStats: () =>
    request<{
      total_customers: number;
      active_plans: number;
      open_tickets: number;
      resolved_tickets: number;
      available_agents: number;
      total_revenue: number;
      pending_bills: number;
    }>('/admin/stats'),

  // --- AI Agent ---
  sendAiChat: (payload: { message: string; customer_id?: string; history?: { role: string; content: string }[]; api_key?: string }) =>
    request<{ reply: string; engine: string; has_gemini_key: boolean; note?: string; warning?: string }>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAiConfig: () =>
    request<{ has_api_key: boolean; model: string; system_name: string; author: string }>('/ai/config'),

  updateAiConfig: (apiKey: string) =>
    request<{ message: string; has_api_key: boolean }>('/ai/config', {
      method: 'POST',
      body: JSON.stringify({ api_key: apiKey }),
    }),
};
