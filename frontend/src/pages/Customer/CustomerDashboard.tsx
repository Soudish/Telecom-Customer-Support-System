import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { ServicePlan, UsageSummary, Bill, SupportTicket, FAQArticle } from '../../types';
import { PaymentModal } from '../../components/PaymentModal';
import { PlanCheckoutModal } from '../../components/PlanCheckoutModal';
import {
  Wifi, Phone, MessageSquare, CreditCard, LifeBuoy, Search, AlertCircle,
  CheckCircle, ArrowUpRight, Clock, ShieldAlert, Sparkles, FileText, ChevronRight,
  TrendingUp, RefreshCw, XCircle, Info, ShieldCheck, AlertTriangle
} from 'lucide-react';

export const CustomerDashboard: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'plans' | 'usage' | 'billing' | 'tickets' | 'faqs'>('overview');

  // Data states
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [faqs, setFaqs] = useState<FAQArticle[]>([]);
  const [faqCategories, setFaqCategories] = useState<string[]>([]);
  const [planStatus, setPlanStatus] = useState<any | null>(null);
  
  // Usage filter
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Ticket form
  const [ticketCategory, setTicketCategory] = useState<'Billing' | 'Network' | 'Plan' | 'Device' | 'Other'>('Network');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');

  // FAQ search
  const [faqKeyword, setFaqKeyword] = useState('');
  const [faqCatFilter, setFaqCatFilter] = useState('All');

  // Modals & Banners
  const [selectedBillForPayment, setSelectedBillForPayment] = useState<Bill | null>(null);
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<ServicePlan | null>(null);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [itemizedBillData, setItemizedBillData] = useState<any | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Load plans, usage, bills, tickets, FAQs
  const loadData = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const [plansData, usageData, billsData, ticketsData, faqsData, cats, statusData] = await Promise.all([
        api.listPlans(false),
        api.getUsageSummary(user.customer_id, fromDate, toDate).catch(() => null),
        api.getCustomerBills(user.customer_id),
        api.getCustomerTickets(user.customer_id),
        api.searchFAQs(),
        api.getFAQCategories().catch(() => ['Billing', 'Network', 'Plans', 'Device', 'General']),
        api.getPlanStatus(user.customer_id).catch(() => null),
      ]);

      setPlans(plansData);
      setUsage(usageData);
      setBills(billsData);
      setTickets(ticketsData);
      setFaqs(faqsData);
      setFaqCategories(cats);
      setPlanStatus(statusData);
    } catch (err: any) {
      console.error('Error fetching customer data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // Handle Plan Deactivation
  const handleConfirmDeactivate = async () => {
    if (!user) return;
    setIsDeactivating(true);
    setStatusMsg(null);
    try {
      const res = await api.changePlan({
        customer_id: user.customer_id,
        deactivate: true,
      });
      setStatusMsg({ type: 'success', text: res.message });
      setDeactivateModalOpen(false);
      await refreshUser();
      loadData();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Plan deactivation failed' });
    } finally {
      setIsDeactivating(false);
    }
  };

  // Raise Ticket (Section 4.1)
  const handleRaiseTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setStatusMsg(null);
    try {
      const res = await api.raiseTicket({
        customer_id: user.customer_id,
        category: ticketCategory,
        subject: ticketSubject,
        description: ticketDesc,
      });
      setStatusMsg({
        type: 'success',
        text: `Ticket ${res.ticket_id} created! Priority: ${res.priority}. Assigned to: ${res.assigned_agent || 'Waiting in Queue'}`
      });
      setTicketSubject('');
      setTicketDesc('');
      const updatedTickets = await api.getCustomerTickets(user.customer_id);
      setTickets(updatedTickets);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to raise ticket' });
    }
  };

  // FAQ Search (Section 6.1)
  const handleFaqSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.searchFAQs(faqKeyword || undefined, faqCatFilter !== 'All' ? faqCatFilter : undefined);
      setFaqs(res);
      setStatusMsg(null);
    } catch (err: any) {
      setFaqs([]);
      setStatusMsg({ type: 'error', text: err.message || 'No FAQ results found' });
    }
  };

  const activePlan = plans.find((p) => p.plan_id === user?.active_plan_id);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-900 rounded-3xl p-6 md:p-8 text-white shadow-xl mb-8 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold uppercase tracking-wider text-blue-100 border border-white/10">
                Customer Portal
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Welcome back, {user?.name}
            </h1>
            <p className="text-sm text-blue-100 mt-1">
              Customer ID: <span className="font-mono font-semibold">{user?.customer_id}</span> • Phone: {user?.phone_no}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/15">
              <span className="text-[11px] text-blue-200 block uppercase font-medium">Current Service Plan</span>
              <span className="text-base font-bold text-white flex items-center gap-1.5 mt-0.5">
                <Wifi className="w-4 h-4 text-emerald-400" />
                {activePlan ? activePlan.plan_name : 'No Active Plan'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Status Alert Banner */}
      {statusMsg && (
        <div
          className={`p-4 rounded-2xl mb-6 text-xs flex items-center justify-between shadow-xs ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMsg.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{statusMsg.text}</span>
          </div>
          <button
            onClick={() => setStatusMsg(null)}
            className="text-slate-400 hover:text-slate-700 ml-4"
          >
            ×
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 mb-8 overflow-x-auto pb-1 text-sm font-semibold">
        {[
          { id: 'overview', label: 'Dashboard Overview', icon: Sparkles },
          { id: 'plans', label: 'Service Plans', icon: Wifi },
          { id: 'usage', label: 'Usage Monitoring', icon: TrendingUp },
          { id: 'billing', label: 'Bills & Payments', icon: CreditCard },
          { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
          { id: 'faqs', label: 'FAQ Knowledgebase', icon: Search },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id as any); setStatusMsg(null); }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* --- TAB 1: OVERVIEW --- */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Active Plan Widget */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Subscription</span>
                  {planStatus?.has_active_plan ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      {planStatus.is_mid_cycle ? `${planStatus.days_remaining}d Left` : 'Active'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                      Unsubscribed
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-1">
                  {planStatus?.active_plan ? planStatus.active_plan.plan_name : (activePlan ? activePlan.plan_name : 'No Active Plan')}
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  {planStatus?.active_plan ? (
                    <>
                      ₹{planStatus.active_plan.monthly_charge}/cycle • {planStatus.active_plan.validity_days} days validity
                      {planStatus.expiry_date && (
                        <span className="block text-emerald-700 font-semibold mt-0.5">
                          Active until {planStatus.expiry_date} ({planStatus.days_remaining} days remaining)
                        </span>
                      )}
                    </>
                  ) : (
                    'Select and subscribe to an active plan to start enjoying high-speed connectivity.'
                  )}
                </p>
              </div>

              <button
                onClick={() => setActiveTab('plans')}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 transition-colors"
              >
                {user?.active_plan_id ? 'Manage / Switch Plan' : 'Browse Service Plans'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Usage Summary Widget */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Data Consumption</span>
                <span className="text-xs font-bold text-blue-600">
                  {usage ? `${usage.percentage_used.data}%` : '0%'}
                </span>
              </div>
              
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>High-Speed 5G Data</span>
                    <span className="font-semibold text-slate-900">
                      {usage ? `${usage.usage_totals.data_gb} / ${usage.plan_limits.data_limit_gb} GB` : '0 GB'}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        (usage?.percentage_used.data || 0) > 80 ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${Math.min(100, usage?.percentage_used.data || 0)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Voice Calls</span>
                    <span className="font-semibold text-slate-800">
                      {usage ? `${usage.usage_totals.call_minutes} mins` : '0 mins'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">SMS Used</span>
                    <span className="font-semibold text-slate-800">
                      {usage ? `${usage.usage_totals.sms_count} SMS` : '0 SMS'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Pending Bill Widget */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Billing Status</span>
                  {bills.length > 0 && bills[0].payment_status === 'Unpaid' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                      Due
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      All Paid
                    </span>
                  )}
                </div>

                {bills.length > 0 && bills[0].payment_status === 'Unpaid' ? (
                  <div>
                    <p className="text-xs text-slate-500">Latest Bill: {bills[0].billing_month}</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">
                      ₹{bills[0].payable_amount || bills[0].total_amount}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Due Date: {bills[0].due_date}</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-base font-bold text-slate-800 mt-2">No pending dues</p>
                    <p className="text-xs text-slate-500 mt-1">Your account is in good standing with zero unpaid invoices.</p>
                  </div>
                )}
              </div>

              {bills.length > 0 && bills[0].payment_status === 'Unpaid' ? (
                <button
                  onClick={() => setSelectedBillForPayment(bills[0])}
                  className="w-full mt-4 py-2.5 px-4 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20"
                >
                  Pay Now with UPI / Card
                </button>
              ) : (
                <button
                  onClick={() => setActiveTab('billing')}
                  className="w-full mt-4 py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                >
                  View Bill History
                </button>
              )}
            </div>

          </div>

          {/* Recent Support Tickets Section */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Active Support Requests</h3>
                <p className="text-xs text-slate-500">Track real-time progress and notes from assigned support engineers</p>
              </div>
              <button
                onClick={() => setActiveTab('tickets')}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                + Raise New Ticket
              </button>
            </div>

            {tickets.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No active support tickets found.</p>
            ) : (
              <div className="space-y-3">
                {tickets.slice(0, 3).map((t) => (
                  <div
                    key={t.ticket_id}
                    className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs font-bold text-slate-700">{t.ticket_id}</span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                          {t.category}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                            t.priority === 'High'
                              ? 'bg-rose-100 text-rose-800'
                              : t.priority === 'Medium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {t.priority} Priority
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900">{t.subject}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Assigned Agent: <span className="font-medium text-slate-700">{t.agent_name || 'In Queue'}</span>
                        {t.resolution_notes && (
                          <span className="block text-emerald-700 font-medium mt-1">
                            Notes: "{t.resolution_notes}"
                          </span>
                        )}
                      </p>
                    </div>

                    <div>
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                          t.status === 'Resolved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : t.status === 'In Progress'
                            ? 'bg-amber-100 text-amber-800'
                            : t.status === 'Waiting'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- TAB 2: PLANS & SUBSCRIPTIONS --- */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Catalogue of Service Plans</h2>
              <p className="text-xs text-slate-500">
                Only one active plan is allowed at a time. Outstanding unpaid bills must be settled before subscribing or changing plans.
              </p>
            </div>

            {user?.active_plan_id && (
              <button
                onClick={() => setDeactivateModalOpen(true)}
                className="px-4 py-2 rounded-xl border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
              >
                Deactivate Current Plan
              </button>
            )}
          </div>

          {/* Active Plan Banner if subscribed */}
          {planStatus?.has_active_plan && planStatus.active_plan && (
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-3xl p-6 text-white border border-blue-500/30 shadow-lg">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Active Subscription
                    </span>
                    {planStatus.is_mid_cycle ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {planStatus.days_remaining} Days Remaining
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Plan Expired
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-black">{planStatus.active_plan.plan_name}</h3>
                  <p className="text-xs text-blue-200 mt-1">
                    Base Charge: ₹{planStatus.active_plan.monthly_charge} • Validity: {planStatus.active_plan.validity_days} Days
                    {planStatus.expiry_date && ` • Valid until ${planStatus.expiry_date}`}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setDeactivateModalOpen(true)}
                    className="px-4 py-2 rounded-xl border border-rose-400/40 text-xs font-bold text-rose-300 hover:bg-rose-500/10 transition-colors"
                  >
                    Deactivate Plan
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((p) => {
              const isCurrent = user?.active_plan_id === p.plan_id;
              return (
                <div
                  key={p.plan_id}
                  className={`bg-white rounded-3xl p-6 border transition-all relative flex flex-col justify-between ${
                    isCurrent
                      ? 'border-blue-600 shadow-lg ring-2 ring-blue-600/20'
                      : 'border-slate-200 shadow-xs hover:border-slate-300'
                  }`}
                >
                  {isCurrent && (
                    <div className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tracking-wide uppercase">
                      Current Plan
                    </div>
                  )}

                  <div>
                    <span className="font-mono text-xs text-slate-400 block mb-1">{p.plan_id}</span>
                    <h3 className="text-lg font-bold text-slate-900">{p.plan_name}</h3>
                    
                    <div className="my-4">
                      <span className="text-3xl font-black text-slate-900">₹{p.monthly_charge}</span>
                      <span className="text-xs text-slate-500 ml-1">/ {p.validity_days} days</span>
                    </div>

                    <div className="space-y-2.5 pt-4 border-t border-slate-100 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Wifi className="w-4 h-4 text-blue-600 shrink-0" />
                        <span><strong>{p.data_limit_gb} GB</strong> High-Speed 5G Data</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span><strong>{p.call_minutes}</strong> Local & STD Minutes</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span><strong>{p.sms_limit}</strong> National SMS</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>Validity: <strong>{p.validity_days} Days</strong></span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100">
                    {isCurrent ? (
                      <div className="w-full py-2.5 px-4 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold text-center flex items-center justify-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Active ({planStatus?.days_remaining ?? p.validity_days}d left)</span>
                      </div>
                    ) : user?.active_plan_id ? (
                      <button
                        onClick={() => setSelectedPlanForCheckout(p)}
                        className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-500/20 flex items-center justify-center gap-2"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Switch to this Plan</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => setSelectedPlanForCheckout(p)}
                        className="w-full py-2.5 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20 flex items-center justify-center gap-2"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Subscribe & Pay</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* --- TAB 3: USAGE MONITORING --- */}
      {activeTab === 'usage' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 bg-white p-6 rounded-3xl border border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Usage Monitoring</h2>
              <p className="text-xs text-slate-500">Filter daily network usage and view remaining quota balances</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
              <button
                onClick={loadData}
                className="px-3.5 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition-colors"
              >
                Apply Range Filter
              </button>
            </div>
          </div>

          {usage && (
            <>
              {/* Gauges */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs text-center">
                  <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 mx-auto flex items-center justify-center mb-3">
                    <Wifi className="w-6 h-6" />
                  </div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">High-Speed Data</h4>
                  <p className="text-3xl font-black text-slate-900 mt-1">{usage.usage_totals.data_gb} GB</p>
                  <p className="text-xs text-slate-500 mt-0.5">Used out of {usage.plan_limits.data_limit_gb} GB</p>
                  
                  <div className="mt-4 p-2.5 rounded-xl bg-blue-50 text-blue-900 text-xs font-medium">
                    Remaining: <strong>{usage.remaining_balance.data_gb} GB</strong>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs text-center">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-3">
                    <Phone className="w-6 h-6" />
                  </div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Voice Calling</h4>
                  <p className="text-3xl font-black text-slate-900 mt-1">{usage.usage_totals.call_minutes} Mins</p>
                  <p className="text-xs text-slate-500 mt-0.5">Used out of {usage.plan_limits.call_limit_minutes} Mins</p>
                  
                  <div className="mt-4 p-2.5 rounded-xl bg-emerald-50 text-emerald-900 text-xs font-medium">
                    Remaining: <strong>{usage.remaining_balance.call_minutes} Mins</strong>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs text-center">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 mx-auto flex items-center justify-center mb-3">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">SMS Services</h4>
                  <p className="text-3xl font-black text-slate-900 mt-1">{usage.usage_totals.sms_count} SMS</p>
                  <p className="text-xs text-slate-500 mt-0.5">Used out of {usage.plan_limits.sms_limit} SMS</p>
                  
                  <div className="mt-4 p-2.5 rounded-xl bg-indigo-50 text-indigo-900 text-xs font-medium">
                    Remaining: <strong>{usage.remaining_balance.sms} SMS</strong>
                  </div>
                </div>
              </div>

              {/* Excess Usage Notice if applicable */}
              {(usage.usage_totals.excess_data_mb > 0 || usage.usage_totals.excess_calls > 0) && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Excess Usage Recorded:</span>
                    <p className="mt-0.5">
                      Excess Data: {(usage.usage_totals.excess_data_mb / 1024).toFixed(2)} GB • Excess Calls: {usage.usage_totals.excess_calls} mins. Excess rates will be appended to the next monthly invoice.
                    </p>
                  </div>
                </div>
              )}

              {/* Daily records table */}
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                  <h3 className="font-bold text-slate-900 text-sm">Daily Network Usage Records (D3 Usage Record)</h3>
                  <span className="text-xs text-slate-500">{usage.daily_records.length} records</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                      <tr>
                        <th className="p-3">Usage Date</th>
                        <th className="p-3">Data (MB)</th>
                        <th className="p-3">Calls (Mins)</th>
                        <th className="p-3">SMS Count</th>
                        <th className="p-3">Excess Data</th>
                        <th className="p-3">Excess Calls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {usage.daily_records.map((r) => (
                        <tr key={r.usage_id} className="hover:bg-slate-50/50">
                          <td className="p-3 font-semibold text-slate-900">{r.usage_date}</td>
                          <td className="p-3">{r.data_mb.toFixed(1)} MB</td>
                          <td className="p-3">{r.call_minutes} mins</td>
                          <td className="p-3">{r.sms_count}</td>
                          <td className="p-3">
                            {r.excess_data_mb > 0 ? (
                              <span className="text-rose-600 font-semibold">{r.excess_data_mb} MB</span>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td className="p-3">
                            {r.excess_minutes > 0 ? (
                              <span className="text-rose-600 font-semibold">{r.excess_minutes} mins</span>
                            ) : (
                              '0'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* --- TAB 4: BILLS & PAYMENTS --- */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Billing & Payments</h2>
              <p className="text-xs text-slate-500">Itemised breakdowns, late fee calculation and multi-mode payment gateway</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-bold text-slate-900 text-sm">Monthly Invoices</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                  <tr>
                    <th className="p-3">Bill ID</th>
                    <th className="p-3">Month</th>
                    <th className="p-3">Plan Charge</th>
                    <th className="p-3">Excess Charge</th>
                    <th className="p-3">GST Tax (18%)</th>
                    <th className="p-3">Total Amount</th>
                    <th className="p-3">Due Date</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.map((b) => (
                    <tr key={b.bill_id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-mono font-bold text-slate-900">{b.bill_id}</td>
                      <td className="p-3 font-semibold">{b.billing_month}</td>
                      <td className="p-3">₹{b.plan_charge.toFixed(2)}</td>
                      <td className="p-3">₹{b.excess_charge.toFixed(2)}</td>
                      <td className="p-3">₹{b.tax_amount.toFixed(2)}</td>
                      <td className="p-3 font-bold text-slate-900">
                        ₹{(b.payable_amount || b.total_amount).toFixed(2)}
                        {b.is_overdue && (
                          <span className="block text-[10px] text-amber-600 font-normal">
                            (incl. ₹{b.calculated_late_fee} late fee)
                          </span>
                        )}
                      </td>
                      <td className="p-3">{b.due_date}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            b.payment_status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {b.payment_status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={async () => {
                              const itemized = await api.getItemizedBill(b.bill_id);
                              setItemizedBillData(itemized);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                          >
                            Breakdown
                          </button>
                          {b.payment_status === 'Unpaid' && (
                            <button
                              onClick={() => setSelectedBillForPayment(b)}
                              className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-sm"
                            >
                              Pay Now
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --- TAB 5: SUPPORT TICKETS --- */}
      {activeTab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Raise ticket form */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs h-fit">
            <h3 className="font-bold text-slate-900 text-base mb-1">Raise Support Ticket</h3>
            <p className="text-xs text-slate-500 mb-4">
              Our intelligent routing algorithm will assign your ticket to an engineer matching your category with the lowest open ticket count.
            </p>

            <form onSubmit={handleRaiseTicket} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Category</label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden bg-white"
                >
                  <option value="Billing">Billing & Invoice Query</option>
                  <option value="Network">Network, Speed & 5G Coverage</option>
                  <option value="Plan">Plan Subscription & Validity</option>
                  <option value="Device">Device & eSIM Troubleshooting</option>
                  <option value="Other">Other Inquiries</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="e.g. 5G signal drop in living room"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  required
                  rows={4}
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  placeholder="Provide details about the issue..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20"
              >
                Submit Support Ticket
              </button>
            </form>
          </div>

          {/* Ticket list */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
              <h3 className="font-bold text-slate-900 text-base mb-1">Track Tickets</h3>
              <p className="text-xs text-slate-500 mb-4">View resolution notes, assigned engineer details, and lifecycle timestamps</p>

              {tickets.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No tickets raised yet.</p>
              ) : (
                <div className="space-y-4">
                  {tickets.map((t) => (
                    <div
                      key={t.ticket_id}
                      className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-slate-900">{t.ticket_id}</span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            {t.category}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                              t.priority === 'High'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : t.priority === 'Medium'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-50 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {t.priority} Priority
                          </span>
                        </div>

                        <span
                          className={`text-xs font-bold px-3 py-1 rounded-full ${
                            t.status === 'Resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : t.status === 'In Progress'
                              ? 'bg-amber-100 text-amber-800'
                              : t.status === 'Waiting'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 mb-1">{t.subject}</h4>
                      <p className="text-xs text-slate-600 mb-3 leading-relaxed">{t.description}</p>

                      <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1 border border-slate-100">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Assigned Support Agent:</span>
                          <span className="font-semibold text-slate-900">{t.agent_name || 'Waiting in assignment queue'}</span>
                        </div>
                        {t.agent_department && (
                          <div className="flex justify-between">
                            <span className="text-slate-500">Department:</span>
                            <span className="text-slate-700">{t.agent_department}</span>
                          </div>
                        )}
                        {t.resolution_notes && (
                          <div className="pt-2 border-t border-slate-200">
                            <span className="text-slate-500 block font-semibold text-[11px] uppercase mb-0.5">
                              Agent Resolution Notes:
                            </span>
                            <p className="text-slate-800 italic">"{t.resolution_notes}"</p>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-between items-center text-[11px] text-slate-400 mt-3 pt-2 border-t border-slate-100">
                        <span>Created: {t.created_time}</span>
                        <span>Updated: {t.last_updated}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- TAB 6: FAQS --- */}
      {activeTab === 'faqs' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Knowledgebase & FAQs</h2>
            <p className="text-xs text-slate-500 mb-4">Search common questions regarding billing, network coverage, and plans</p>

            <form onSubmit={handleFaqSearch} className="flex flex-col sm:flex-row gap-3 mb-6">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={faqKeyword}
                  onChange={(e) => setFaqKeyword(e.target.value)}
                  placeholder="Search keywords e.g. billing, late fee, eSIM..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              <select
                value={faqCatFilter}
                onChange={(e) => setFaqCatFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden bg-white"
              >
                <option value="All">All Categories</option>
                {faqCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <button
                type="submit"
                className="px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-colors"
              >
                Search FAQs
              </button>
            </form>

            <div className="space-y-3">
              {faqs.map((f) => (
                <div key={f.faq_id} className="p-4 rounded-2xl border border-slate-200 bg-white">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      {f.category}
                    </span>
                    <h4 className="font-bold text-sm text-slate-900">{f.question}</h4>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{f.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Payment Gateway Modal for Bills */}
      {selectedBillForPayment && (
        <PaymentModal
          bill={selectedBillForPayment}
          isOpen={true}
          onClose={() => setSelectedBillForPayment(null)}
          onSuccess={() => {
            loadData();
          }}
        />
      )}

      {/* Plan Checkout & Mid-Cycle Protection Modal */}
      {selectedPlanForCheckout && user && (
        <PlanCheckoutModal
          isOpen={true}
          targetPlan={selectedPlanForCheckout}
          planStatus={planStatus}
          customerId={user.customer_id}
          onClose={() => setSelectedPlanForCheckout(null)}
          onSuccess={() => {
            refreshUser();
            loadData();
          }}
        />
      )}

      {/* Plan Deactivation Confirmation Modal */}
      {deactivateModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h3 className="font-bold text-slate-900 text-lg text-center mb-2">
              Deactivate Current Plan?
            </h3>

            <p className="text-xs text-slate-600 text-center leading-relaxed mb-6">
              Are you sure you want to deactivate{' '}
              <strong>{planStatus?.active_plan?.plan_name || 'your current plan'}</strong>? 
              Your active subscription and remaining data quotas will be suspended until a new plan is subscribed.
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDeactivateModalOpen(false)}
                className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Keep Plan Active
              </button>
              <button
                type="button"
                disabled={isDeactivating}
                onClick={handleConfirmDeactivate}
                className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition-colors shadow-md shadow-rose-500/20 flex items-center justify-center gap-2"
              >
                {isDeactivating ? (
                  <span>Deactivating...</span>
                ) : (
                  <span>Confirm Deactivate</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Itemized Bill Details Modal */}
      {itemizedBillData && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 mb-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Itemised Invoice Breakdown</h3>
                <p className="text-xs text-slate-500">Bill ID: {itemizedBillData.bill.bill_id}</p>
              </div>
              <button
                onClick={() => setItemizedBillData(null)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 mb-6">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Customer Name:</span>
                <span className="font-semibold text-slate-900">{itemizedBillData.bill.customer_name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Subscribed Plan:</span>
                <span className="font-semibold text-slate-900">{itemizedBillData.bill.plan_name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Billing Month:</span>
                <span>{itemizedBillData.bill.billing_month}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Base Monthly Plan Charge:</span>
                <span className="font-mono">₹{itemizedBillData.bill.plan_charge.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Excess Usage Charges:</span>
                <span className="font-mono text-amber-600">+₹{itemizedBillData.bill.excess_charge.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Telecom Regulatory Tax (18% GST):</span>
                <span className="font-mono">+₹{itemizedBillData.bill.tax_amount.toFixed(2)}</span>
              </div>
              {itemizedBillData.late_fee > 0 && (
                <div className="flex justify-between py-1 border-b border-slate-100 text-rose-600 font-semibold">
                  <span>Overdue Late Fee:</span>
                  <span className="font-mono">+₹{itemizedBillData.late_fee.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 text-sm font-bold text-slate-900">
                <span>Total Payable:</span>
                <span className="text-blue-600">₹{itemizedBillData.payable_amount.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={() => setItemizedBillData(null)}
              className="w-full py-2.5 px-4 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800"
            >
              Close Breakdown
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
