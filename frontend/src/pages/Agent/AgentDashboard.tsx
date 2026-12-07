import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { NotificationLog, SupportTicket, SupportAgent } from '../../types';
import {
  Bell, CheckCircle2, MessageSquare,
  RefreshCw, Send, AlertTriangle
} from 'lucide-react';

export const AgentDashboard: React.FC = () => {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [agentProfile, setAgentProfile] = useState<SupportAgent | null>(null);
  const [escalationAlerts, setEscalationAlerts] = useState<NotificationLog[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [newStatus, setNewStatus] = useState<'Open' | 'In Progress' | 'Resolved' | 'Closed'>('In Progress');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAgentData = async () => {
    if (!user) return;
    try {
      const [ticketsList, agentsList, notifs] = await Promise.all([
        api.getAgentTickets(user.customer_id),
        api.listAgents(),
        api.getCustomerNotifications(user.customer_id).catch(() => []),
      ]);

      setTickets(ticketsList);
      const current = agentsList.find((a) => a.agent_id === user.customer_id || a.email === user.email);
      if (current) setAgentProfile(current);
      setEscalationAlerts(
        notifs.filter((n) => n.alert_type === 'Escalation Alert' && n.is_read === 0)
      );
    } catch (err: any) {
      console.error('Failed to load agent portal data:', err);
    }
  };

  useEffect(() => {
    loadAgentData();
    const interval = setInterval(loadAgentData, 10000);
    return () => clearInterval(interval);
  }, [user]);

  const handleDismissEscalationAlerts = async () => {
    if (!user) return;
    try {
      await api.markNotificationsRead(user.customer_id);
      setEscalationAlerts([]);
    } catch (err: any) {
      console.error('Failed to mark alerts read:', err);
    }
  };

  const handleSelectTicketFromAlert = (alertMsg: string) => {
    const match = alertMsg.match(/TKT-[A-Z0-9]+/i);
    if (!match) return;
    const found = tickets.find((t) => t.ticket_id.toUpperCase() === match[0].toUpperCase());
    if (found) {
      setSelectedTicket(found);
      setNewStatus(found.status as any);
      setResolutionNotes(found.resolution_notes || '');
    }
  };

  const handleUpdateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !user) return;
    setIsUpdating(true);
    setMessage(null);

    try {
      const res = await api.updateTicketStatus({
        ticket_id: selectedTicket.ticket_id,
        agent_id: user.customer_id,
        new_status: newStatus,
        resolution_notes: resolutionNotes,
      });

      setMessage({
        type: 'success',
        text: `Ticket ${res.ticket_id} status updated to '${res.status}'!${
          res.agent_availability ? ` Your status is now '${res.agent_availability}'.` : ''
        }`,
      });
      setSelectedTicket(null);
      setResolutionNotes('');
      loadAgentData();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update ticket status' });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAvailabilityChange = async (statusVal: string) => {
    if (!agentProfile) return;
    try {
      await api.setAgentAvailability(agentProfile.agent_id, statusVal);
      loadAgentData();
    } catch (err: any) {
      alert(err.message || 'Failed to update availability status');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      
      {/* Agent Header Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl mb-8 flex flex-col md:flex-row justify-between md:items-center gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold uppercase tracking-wider text-emerald-100 border border-white/10">
              Support Agent Portal
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            NOC Support Desk: {user?.name}
          </h1>
          <p className="text-sm text-emerald-100 mt-1">
            Agent ID: <span className="font-mono font-semibold">{user?.customer_id}</span> • Skill: <span className="font-semibold">{agentProfile?.skill_area || 'General'}</span> • Shift: {agentProfile?.shift || 'Morning'}
          </p>
        </div>

        {/* Workload & Availability Controls */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15 text-center">
            <span className="text-[11px] text-emerald-200 block uppercase font-medium">Assigned Open Workload</span>
            <span className="text-xl font-black text-white">
              {agentProfile?.open_ticket_count || 0} / 3 Tickets
            </span>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-1.5 rounded-2xl border border-white/15 flex items-center gap-1 text-xs">
            {['Available', 'Busy', 'Offline'].map((st) => (
              <button
                key={st}
                onClick={() => handleAvailabilityChange(st)}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
                  agentProfile?.availability_status === st
                    ? 'bg-white text-emerald-900 shadow-sm'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {escalationAlerts.length > 0 && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-900 font-bold text-xs">
              <Bell className="w-4 h-4 text-rose-600 animate-bounce" />
              <span>
                {escalationAlerts.length} New Customer Escalation Notification
                {escalationAlerts.length > 1 ? 's' : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={handleDismissEscalationAlerts}
              className="text-[11px] font-semibold text-rose-700 hover:underline"
            >
              Mark all as read
            </button>
          </div>
          <div className="space-y-2">
            {escalationAlerts.map((n) => (
              <div
                key={n.notification_id}
                className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-rose-200 text-xs"
              >
                <div className="flex items-start gap-2 text-slate-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">{n.message_text}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{n.sent_time}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectTicketFromAlert(n.message_text)}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 shrink-0"
                >
                  Open Ticket
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {message && (
        <div
          className={`p-4 rounded-2xl mb-6 text-xs flex items-center justify-between shadow-xs ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-slate-700">×</button>
        </div>
      )}

      {/* Main Ticket Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Ticket List Queue */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Assigned Tickets Queue</h3>
                <p className="text-xs text-slate-500">Sorted by Priority (High to Low) and Creation Timestamp</p>
              </div>
              <button
                onClick={loadAgentData}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {tickets.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-2 text-emerald-400" />
                <p className="text-sm font-semibold text-slate-700">Queue is Clear!</p>
                <p className="text-xs text-slate-400 mt-1">No pending tickets currently assigned to you.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => {
                  const isSelected = selectedTicket?.ticket_id === t.ticket_id;
                  return (
                    <div
                      key={t.ticket_id}
                      onClick={() => {
                        setSelectedTicket(t);
                        setNewStatus(t.status as any);
                        setResolutionNotes(t.resolution_notes || '');
                      }}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-600/20 shadow-md'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-slate-900">{t.ticket_id}</span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {t.category}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                              t.priority === 'High'
                                ? 'bg-rose-100 text-rose-800 font-bold'
                                : t.priority === 'Medium'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {t.priority}
                          </span>
                          {Boolean(t.is_escalated) && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-rose-600 text-white">
                              Escalated
                            </span>
                          )}
                        </div>

                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            t.status === 'Resolved' || t.status === 'Closed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : t.status === 'In Progress'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>

                      <h4 className="font-bold text-sm text-slate-900 mb-1">{t.subject}</h4>
                      <p className="text-xs text-slate-600 line-clamp-2 mb-2">{t.description}</p>

                      <div className="flex justify-between items-center text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                        <span>Customer: <strong className="text-slate-700">{t.customer_name}</strong> ({t.customer_phone})</span>
                        <span>Created: {t.created_time}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Update Ticket Form (4.3) */}
        <div>
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs sticky top-24">
            <h3 className="font-bold text-slate-900 text-base mb-1">Update Status & Notes</h3>
            <p className="text-xs text-slate-500 mb-4">
              Select a ticket from the queue to update its lifecycle state and enter resolution remarks.
            </p>

            {selectedTicket ? (
              <form onSubmit={handleUpdateTicket} className="space-y-4">
                <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1 border border-slate-200">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ticket ID:</span>
                    <span className="font-mono font-bold text-slate-900">{selectedTicket.ticket_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Customer:</span>
                    <span className="font-medium text-slate-800">{selectedTicket.customer_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Category:</span>
                    <span className="font-medium text-slate-800">{selectedTicket.category}</span>
                  </div>
                  {selectedTicket.customer_followup && (
                    <div className="pt-2 mt-2 border-t border-slate-200">
                      <span className="text-[11px] font-bold text-rose-700 block uppercase mb-1">
                        Customer Escalation / Follow-Up
                      </span>
                      <p className="text-[11px] text-rose-900 bg-rose-50 p-2 rounded-lg border border-rose-200 whitespace-pre-line">
                        {selectedTicket.customer_followup}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New Ticket Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden bg-white"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Resolution Notes (Mandatory)
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Describe diagnostic actions taken, tower re-alignments, billing adjustment details, or root cause..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isUpdating}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition-colors shadow-md shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isUpdating ? 'Saving Update...' : 'Commit Status Update'}
                </button>
              </form>
            ) : (
              <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs">Click any ticket on the left to review and update its status.</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
