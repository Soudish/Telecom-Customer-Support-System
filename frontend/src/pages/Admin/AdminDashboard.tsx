import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { ServicePlan, SupportAgent, NotificationLog } from '../../types';
import {
  Shield, Users, Wifi, CreditCard, Activity, Bell, Plus, Edit2, ToggleLeft, ToggleRight,
  AlertCircle, CheckCircle2, RotateCcw, Play, RefreshCw, Trash2, Cpu
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<'kpis' | 'plans' | 'agents' | 'usage-feed' | 'billing-run' | 'audit-log'>('kpis');

  // Stats
  const [stats, setStats] = useState<any>(null);
  
  // Plans
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<ServicePlan | null>(null);
  const [planForm, setPlanForm] = useState({
    plan_name: '',
    monthly_charge: 499,
    data_limit_gb: 50,
    call_minutes: 2000,
    sms_limit: 100,
    validity_days: 28,
  });

  // Agents
  const [agents, setAgents] = useState<SupportAgent[]>([]);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [agentForm, setAgentForm] = useState({
    name: '',
    department: 'NOC Operations',
    skill_area: 'Network' as 'Billing' | 'Network' | 'Plan' | 'Device' | 'Other',
    phone_no: '',
    email: '',
    shift: 'Morning' as 'Morning' | 'Evening' | 'Night',
    availability_status: 'Available' as 'Available' | 'Busy' | 'Offline',
  });

  // Network Usage Feed Simulation (5.2)
  const [usageFeedCustomer, setUsageFeedCustomer] = useState('CUST-10001');
  const [usageFeedDataMb, setUsageFeedDataMb] = useState(20000);
  const [usageFeedCalls, setUsageFeedCalls] = useState(150);
  const [usageFeedSms, setUsageFeedSms] = useState(10);
  const [usageFeedDate, setUsageFeedDate] = useState(new Date().toISOString().slice(0, 10));

  // Billing Run (3.1)
  const [billingCustomer, setBillingCustomer] = useState('CUST-10001');
  const [billingMonth, setBillingMonth] = useState('2026-11');

  // Audit Logs (D8)
  const [auditLogs, setAuditLogs] = useState<NotificationLog[]>([]);

  // Messages
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const loadAllAdminData = async () => {
    setIsLoading(true);
    try {
      const [kpis, allPlans, allAgents, logs] = await Promise.all([
        api.getAdminStats().catch(() => null),
        api.listPlans(true),
        api.listAgents(),
        api.getNotificationAuditLog(),
      ]);

      if (kpis) setStats(kpis);
      setPlans(allPlans);
      setAgents(allAgents);
      setAuditLogs(logs);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllAdminData();
  }, []);

  // Save Plan (Section 2.1)
  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      if (editingPlan) {
        await api.updatePlan(editingPlan.plan_id, planForm);
        setMsg({ type: 'success', text: `Plan ${editingPlan.plan_id} updated successfully!` });
      } else {
        const res = await api.createPlan(planForm);
        setMsg({ type: 'success', text: `New plan added! Plan ID: ${res.plan_id}` });
      }
      setPlanModalOpen(false);
      setEditingPlan(null);
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Failed to save plan' });
    }
  };

  // Toggle Plan Status (2.1)
  const handleTogglePlan = async (planId: string) => {
    try {
      const res = await api.togglePlanStatus(planId);
      setMsg({ type: 'success', text: res.message });
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Failed to toggle plan status' });
    }
  };

  // Save Agent (Section 6.2)
  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.createAgent(agentForm);
      setMsg({ type: 'success', text: `Agent added successfully! Agent ID: ${res.agent_id}` });
      setAgentModalOpen(false);
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Failed to add agent' });
    }
  };

  // Deactivate Agent with open ticket protection (Section 6.2)
  const handleDeactivateAgent = async (agentId: string) => {
    setMsg(null);
    try {
      const res = await api.deactivateAgent(agentId);
      setMsg({ type: 'success', text: res.message });
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Cannot deactivate agent' });
    }
  };

  // Simulate Network Usage Feed Import (Section 5.2)
  const handleImportUsageFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.importUsageRecord({
        customer_id: usageFeedCustomer,
        date: usageFeedDate,
        data_mb: Number(usageFeedDataMb),
        call_minutes: Number(usageFeedCalls),
        sms_count: Number(usageFeedSms),
      });

      setMsg({
        type: 'success',
        text: `Usage feed ingested (ID: ${res.usage_id}). Excess Data: ${res.excess_data_mb} MB. Cumulative usage reached ${res.cumulative_data_percent}%.`
      });
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Usage import failed' });
    }
  };

  // Trigger Bill Run (Section 3.1)
  const handleTriggerBillRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.generateBill({
        customer_id: billingCustomer,
        billing_month: billingMonth,
      });

      setMsg({
        type: 'success',
        text: `Monthly bill generated for ${billingCustomer}! Bill ID: ${res.bill_id}. Amount: ₹${res.total_amount}. Due: ${res.due_date}`
      });
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Bill generation failed' });
    }
  };

  // Retry Alert (Section 6.3)
  const handleRetryAlert = async (notificationId: string) => {
    try {
      await api.retryNotification(notificationId);
      setMsg({ type: 'success', text: 'Alert retried successfully!' });
      loadAllAdminData();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Retry failed' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      
      {/* Banner */}
      <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl mb-8 flex flex-col md:flex-row justify-between md:items-center gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold uppercase tracking-wider text-purple-100 border border-white/10">
              System Administration • DFD Level 0 & 1
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Telecom Operations & Control Center
          </h1>
          <p className="text-sm text-purple-100 mt-1">
            Logged in as Administrator • Soudish Laha 
          </p>
        </div>

        <button
          onClick={loadAllAdminData}
          className="px-4 py-2 rounded-2xl bg-white/10 backdrop-blur-md hover:bg-white/20 text-white font-semibold text-xs border border-white/20 flex items-center gap-2 transition-colors self-start md:self-auto"
        >
          <RefreshCw className="w-4 h-4" /> Refresh System State
        </button>
      </div>

      {msg && (
        <div
          className={`p-4 rounded-2xl mb-6 text-xs flex items-center justify-between shadow-xs ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <span>{msg.text}</span>
          <button onClick={() => setMsg(null)} className="text-slate-400 hover:text-slate-700">×</button>
        </div>
      )}

      {/* Admin Subtabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 mb-8 overflow-x-auto pb-1 text-sm font-semibold">
        {[
          { id: 'kpis', label: 'System Analytics', icon: Activity },
          { id: 'plans', label: 'Plan Administration', icon: Wifi },
          { id: 'agents', label: 'Agent Management', icon: Users },
          { id: 'usage-feed', label: 'Network Usage Feed Simulation', icon: Cpu },
          { id: 'billing-run', label: 'Billing Generation Runner', icon: CreditCard },
          { id: 'audit-log', label: 'Notification Log & Retries', icon: Bell },
        ].map((t) => {
          const Icon = t.icon;
          const isActive = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => { setActiveSubTab(t.id as any); setMsg(null); }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-purple-700 text-white shadow-md shadow-purple-500/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* --- SUBTAB 1: SYSTEM KPIS --- */}
      {activeSubTab === 'kpis' && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-400 font-bold uppercase">Total Customers</span>
              <p className="text-3xl font-black text-slate-900 mt-1">{stats.total_customers}</p>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-400 font-bold uppercase">Active Service Plans</span>
              <p className="text-3xl font-black text-slate-900 mt-1">{stats.active_plans}</p>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-400 font-bold uppercase">Pending Open Tickets</span>
              <p className="text-3xl font-black text-amber-600 mt-1">{stats.open_tickets}</p>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-400 font-bold uppercase">Total Paid Revenue</span>
              <p className="text-3xl font-black text-emerald-600 mt-1">₹{stats.total_revenue}</p>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
            <h3 className="font-bold text-slate-900 text-sm mb-2">System Architecture & Compliance Overview</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="font-bold text-slate-900 block mb-1">Process 0.1: User Authentication</span>
                <p>Enforces 5-strike account lockout, OTP password resets, and 15-minute inactivity timeout.</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="font-bold text-slate-900 block mb-1">Process 0.3: Billing & Payments</span>
                <p>Itemized invoices, automatic overdue late fee computation, and multi-channel UPI/Card/NetBanking gateways.</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="font-bold text-slate-900 block mb-1">Process 0.4: Intelligent Routing</span>
                <p>Ticket auto-assignment based on category skills and minimum workload with fallback waiting queue.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- SUBTAB 2: PLANS MANAGEMENT --- */}
      {activeSubTab === 'plans' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Service Plan Administration</h2>
              <p className="text-xs text-slate-500">Add, edit or deactivate service plans with charge and limit parameters</p>
            </div>
            <button
              onClick={() => {
                setEditingPlan(null);
                setPlanForm({
                  plan_name: '',
                  monthly_charge: 499,
                  data_limit_gb: 50,
                  call_minutes: 2000,
                  sms_limit: 100,
                  validity_days: 28,
                });
                setPlanModalOpen(true);
              }}
              className="px-4 py-2 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 transition-colors flex items-center gap-1.5 shadow-md shadow-purple-500/20"
            >
              <Plus className="w-4 h-4" /> Add New Plan
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                  <tr>
                    <th className="p-3">Plan ID</th>
                    <th className="p-3">Plan Name</th>
                    <th className="p-3">Monthly Charge</th>
                    <th className="p-3">Data Limit</th>
                    <th className="p-3">Call Mins</th>
                    <th className="p-3">SMS Limit</th>
                    <th className="p-3">Validity</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plans.map((p) => (
                    <tr key={p.plan_id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-mono font-bold text-slate-900">{p.plan_id}</td>
                      <td className="p-3 font-semibold text-slate-900">{p.plan_name}</td>
                      <td className="p-3 font-bold text-slate-900">₹{p.monthly_charge}</td>
                      <td className="p-3">{p.data_limit_gb} GB</td>
                      <td className="p-3">{p.call_minutes} mins</td>
                      <td className="p-3">{p.sms_limit}</td>
                      <td className="p-3">{p.validity_days} days</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            p.plan_status === 'Active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {p.plan_status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditingPlan(p);
                              setPlanForm({
                                plan_name: p.plan_name,
                                monthly_charge: p.monthly_charge,
                                data_limit_gb: p.data_limit_gb,
                                call_minutes: p.call_minutes,
                                sms_limit: p.sms_limit,
                                validity_days: p.validity_days,
                              });
                              setPlanModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="Edit Plan"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleTogglePlan(p.plan_id)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="Toggle Active/Inactive"
                          >
                            {p.plan_status === 'Active' ? (
                              <ToggleRight className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <ToggleLeft className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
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

      {/* --- SUBTAB 3: AGENTS MANAGEMENT --- */}
      {activeSubTab === 'agents' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Support Agent Management</h2>
              <p className="text-xs text-slate-500">
                Add, edit, or deactivate agents. Deactivation is protected against agents with open tickets.
              </p>
            </div>
            <button
              onClick={() => setAgentModalOpen(true)}
              className="px-4 py-2 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 transition-colors flex items-center gap-1.5 shadow-md shadow-purple-500/20"
            >
              <Plus className="w-4 h-4" /> Add Support Agent
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                  <tr>
                    <th className="p-3">Agent ID</th>
                    <th className="p-3">Name</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Skill Area</th>
                    <th className="p-3">Shift</th>
                    <th className="p-3">Availability</th>
                    <th className="p-3">Open Tickets</th>
                    <th className="p-3">Contact</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {agents.map((a) => (
                    <tr key={a.agent_id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-mono font-bold text-slate-900">{a.agent_id}</td>
                      <td className="p-3 font-semibold text-slate-900">{a.name}</td>
                      <td className="p-3">{a.department}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                          {a.skill_area}
                        </span>
                      </td>
                      <td className="p-3">{a.shift}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            a.availability_status === 'Available'
                              ? 'bg-emerald-100 text-emerald-800'
                              : a.availability_status === 'Busy'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {a.availability_status}
                        </span>
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        {a.open_ticket_count >= 3 ? (
                          <span className="text-rose-600 font-bold">{a.open_ticket_count} / 3 (Busy)</span>
                        ) : a.open_ticket_count > 0 ? (
                          <span className="text-amber-600 font-bold">{a.open_ticket_count} / 3 active</span>
                        ) : (
                          '0 / 3'
                        )}
                      </td>
                      <td className="p-3 text-slate-500">{a.email}</td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleDeactivateAgent(a.agent_id)}
                          className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold"
                          title="Deactivate Agent"
                        >
                          Deactivate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --- SUBTAB 4: NETWORK USAGE FEED SIMULATOR --- */}
      {activeSubTab === 'usage-feed' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs max-w-2xl mx-auto">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Network Usage Ingestion Feed</h2>
            <p className="text-xs text-slate-500 mb-6">
              Simulates incoming daily CDR / data feed from the network infrastructure. Automatically detects excess usage and triggers 80% & 100% threshold alerts.
            </p>

            <form onSubmit={handleImportUsageFeed} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Customer ID</label>
                <input
                  type="text"
                  required
                  value={usageFeedCustomer}
                  onChange={(e) => setUsageFeedCustomer(e.target.value)}
                  placeholder="CUST-10001"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Usage Date</label>
                <input
                  type="date"
                  required
                  value={usageFeedDate}
                  onChange={(e) => setUsageFeedDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Data Consumed (MB)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={usageFeedDataMb}
                    onChange={(e) => setUsageFeedDataMb(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">{(usageFeedDataMb/1024).toFixed(1)} GB</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Voice Calls (Mins)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={usageFeedCalls}
                    onChange={(e) => setUsageFeedCalls(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SMS Count</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={usageFeedSms}
                    onChange={(e) => setUsageFeedSms(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 transition-colors shadow-md shadow-purple-500/20 flex items-center justify-center gap-2"
              >
                <Cpu className="w-4 h-4" /> Ingest Daily CDR & Calculate Limits
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --- SUBTAB 5: BILLING GENERATION RUNNER --- */}
      {activeSubTab === 'billing-run' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs max-w-xl mx-auto">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Monthly Bill Generation Runner</h2>
            <p className="text-xs text-slate-500 mb-6">
              Formula: Monthly Bill = Plan charge + excess-usage charge + 18% regulatory tax (GST). Sets initial status to Unpaid with 15-day due date.
            </p>

            <form onSubmit={handleTriggerBillRun} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Customer ID</label>
                <input
                  type="text"
                  required
                  value={billingCustomer}
                  onChange={(e) => setBillingCustomer(e.target.value)}
                  placeholder="CUST-10001"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Month (YYYY-MM)</label>
                <input
                  type="month"
                  required
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 transition-colors shadow-md shadow-purple-500/20 flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" /> Generate Monthly Bill
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --- SUBTAB 6: NOTIFICATION AUDIT LOG --- */}
      {activeSubTab === 'audit-log' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Notification Audit Log</h2>
              <p className="text-xs text-slate-500">
                Audits all sent alerts (Email/SMS), tracks delivery status, and provides 3-attempt automated retries.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-100">
                  <tr>
                    <th className="p-3">Notification ID</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Alert Type</th>
                    <th className="p-3">Message Text</th>
                    <th className="p-3">Channel</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Retries</th>
                    <th className="p-3">Sent Time</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((n) => (
                    <tr key={n.notification_id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-mono font-bold text-slate-900">{n.notification_id}</td>
                      <td className="p-3">
                        <span className="font-semibold text-slate-900 block">{n.customer_name || n.customer_id}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{n.customer_id}</span>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">{n.alert_type}</td>
                      <td className="p-3 max-w-xs truncate text-slate-600" title={n.message_text}>
                        {n.message_text}
                      </td>
                      <td className="p-3">{n.channel}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            n.delivery_status === 'Delivered'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {n.delivery_status}
                        </span>
                      </td>
                      <td className="p-3 font-mono">{n.retry_count} / 3</td>
                      <td className="p-3 text-slate-400">{n.sent_time}</td>
                      <td className="p-3 text-right">
                        {n.delivery_status !== 'Delivered' && n.retry_count < 3 && (
                          <button
                            onClick={() => handleRetryAlert(n.notification_id)}
                            className="px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-semibold"
                          >
                            Retry Alert
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Plan Add/Edit Modal */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="font-bold text-slate-900 text-base mb-4">
              {editingPlan ? `Edit Service Plan (${editingPlan.plan_id})` : 'Add New Service Plan'}
            </h3>

            <form onSubmit={handleSavePlan} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Name</label>
                <input
                  type="text"
                  required
                  value={planForm.plan_name}
                  onChange={(e) => setPlanForm({ ...planForm, plan_name: e.target.value })}
                  placeholder="e.g. 5G Family Gold"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Charge (₹)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={planForm.monthly_charge}
                    onChange={(e) => setPlanForm({ ...planForm, monthly_charge: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Data Limit (GB)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={planForm.data_limit_gb}
                    onChange={(e) => setPlanForm({ ...planForm, data_limit_gb: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Call Mins</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={planForm.call_minutes}
                    onChange={(e) => setPlanForm({ ...planForm, call_minutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SMS Limit</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={planForm.sms_limit}
                    onChange={(e) => setPlanForm({ ...planForm, sms_limit: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Validity (Days)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={planForm.validity_days}
                    onChange={(e) => setPlanForm({ ...planForm, validity_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="flex-1 py-2 px-3 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-3 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 shadow-md shadow-purple-500/20"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agent Add Modal */}
      {agentModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="font-bold text-slate-900 text-base mb-4">Add Support Agent</h3>

            <form onSubmit={handleSaveAgent} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Agent Full Name</label>
                <input
                  type="text"
                  required
                  value={agentForm.name}
                  onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
                  placeholder="e.g. Suman Sen"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Skill Area</label>
                  <select
                    value={agentForm.skill_area}
                    onChange={(e) => setAgentForm({ ...agentForm, skill_area: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden bg-white"
                  >
                    <option value="Billing">Billing</option>
                    <option value="Network">Network</option>
                    <option value="Plan">Plan</option>
                    <option value="Device">Device</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Shift</label>
                  <select
                    value={agentForm.shift}
                    onChange={(e) => setAgentForm({ ...agentForm, shift: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden bg-white"
                  >
                    <option value="Morning">Morning</option>
                    <option value="Evening">Evening</option>
                    <option value="Night">Night</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={agentForm.department}
                  onChange={(e) => setAgentForm({ ...agentForm, department: e.target.value })}
                  placeholder="NOC / Customer Support"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={agentForm.phone_no}
                    onChange={(e) => setAgentForm({ ...agentForm, phone_no: e.target.value })}
                    placeholder="9811122299"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={agentForm.email}
                    onChange={(e) => setAgentForm({ ...agentForm, email: e.target.value })}
                    placeholder="agent.name@telecom.com"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setAgentModalOpen(false)}
                  className="flex-1 py-2 px-3 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-3 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 shadow-md shadow-purple-500/20"
                >
                  Save Agent Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
