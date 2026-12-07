import React, { useMemo, useState } from 'react';
import { api } from '../api/client';
import { SupportTicket } from '../types';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface TicketTrackerProps {
  customerId: string;
  tickets: SupportTicket[];
  onRefresh: () => Promise<void> | void;
  onStatusMessage?: (msg: { type: 'success' | 'error'; text: string }) => void;
  isRefreshing?: boolean;
  highlightedTicketId?: string | null;
}

type StatusFilter = 'All' | 'Active' | 'Waiting' | 'Open' | 'In Progress' | 'Resolved' | 'Closed';

const PRIORITY_STYLES: Record<SupportTicket['priority'], string> = {
  High: 'bg-rose-50 text-rose-700 border border-rose-200',
  Medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  Low: 'bg-slate-50 text-slate-700 border border-slate-200',
};

const STATUS_BADGE_STYLES: Record<SupportTicket['status'], string> = {
  Waiting: 'bg-purple-100 text-purple-800 border border-purple-200',
  Open: 'bg-blue-100 text-blue-800 border border-blue-200',
  'In Progress': 'bg-amber-100 text-amber-800 border border-amber-200',
  Resolved: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
  Closed: 'bg-slate-200 text-slate-800 border border-slate-300',
};

const QUICK_FOLLOWUPS = [
  'Issue is still unresolved — please prioritize',
  'Taking longer than expected, requesting update',
  'Urgent service disruption affecting connectivity',
];

function isTicketAssigned(ticket: SupportTicket) {
  return Boolean(ticket.is_assigned || ticket.assigned_time);
}

function getTicketAgeInfo(createdTime: string) {
  const parsed = new Date(createdTime.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) {
    return { label: '', isDelayed: false };
  }
  const diffMs = Math.max(0, Date.now() - parsed.getTime());
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays >= 1) {
    return { label: `Open ${diffDays}d`, isDelayed: true };
  }
  if (diffHours >= 1) {
    return { label: `Open ${diffHours}h`, isDelayed: diffHours >= 12 };
  }
  const diffMins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return { label: `Open ${diffMins}m`, isDelayed: false };
}

function getLifecycleStep(ticket: SupportTicket) {
  const isResolved = ticket.status === 'Resolved' || ticket.status === 'Closed';
  const isInProgress = ticket.status === 'In Progress';
  const assigned = isTicketAssigned(ticket);

  return [
    {
      label: 'Submitted',
      time: ticket.created_time,
      state: 'done' as const,
    },
    {
      label: ticket.status === 'Waiting' && !assigned ? 'Waiting Queue' : 'Assigned',
      time: ticket.assigned_time || (assigned ? 'Assigned' : 'Pending'),
      state: assigned ? ('done' as const) : ticket.status === 'Waiting' ? ('waiting' as const) : ('pending' as const),
    },
    {
      label: 'In Progress',
      time: isInProgress ? 'Active now' : isResolved ? 'Completed' : 'Pending',
      state: isResolved ? ('done' as const) : isInProgress ? ('active' as const) : ('pending' as const),
    },
    {
      label: ticket.status === 'Closed' ? 'Closed' : 'Resolved',
      time: ticket.resolved_time || (isResolved ? ticket.last_updated : 'Pending'),
      state: isResolved ? ('done' as const) : ('pending' as const),
    },
  ];
}

export const TicketTracker: React.FC<TicketTrackerProps> = ({
  customerId,
  tickets,
  onRefresh,
  onStatusMessage,
  isRefreshing = false,
  highlightedTicketId = null,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [escalatingTicketId, setEscalatingTicketId] = useState<string | null>(null);
  const [followupNote, setFollowupNote] = useState('');
  const [isSubmittingEscalate, setIsSubmittingEscalate] = useState(false);
  const [cardFeedback, setCardFeedback] = useState<{ ticketId: string; type: 'success' | 'error'; text: string } | null>(null);

  const counts = useMemo(() => {
    const openOrWaiting = tickets.filter((t) => t.status === 'Open' || t.status === 'Waiting').length;
    const inProgress = tickets.filter((t) => t.status === 'In Progress').length;
    const resolvedOrClosed = tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length;
    return {
      total: tickets.length,
      openOrWaiting,
      inProgress,
      resolvedOrClosed,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;

      if (statusFilter === 'Active') {
        if (!['Open', 'Waiting', 'In Progress'].includes(t.status)) return false;
      } else if (statusFilter === 'Resolved') {
        if (t.status !== 'Resolved' && t.status !== 'Closed') return false;
      } else if (statusFilter !== 'All' && t.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return (
        t.ticket_id.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter, categoryFilter]);

  const handleEscalateSubmit = async (e: React.FormEvent, ticketId: string) => {
    e.preventDefault();
    const trimmed = followupNote.trim();
    if (trimmed.length < 3) {
      setCardFeedback({
        ticketId,
        type: 'error',
        text: 'Please enter at least 3 characters or choose a quick follow-up option.',
      });
      return;
    }
    setCardFeedback(null);
    setIsSubmittingEscalate(true);
    try {
      const res = await api.escalateTicket(ticketId, {
        customer_id: customerId,
        followup_note: trimmed,
      });
      setEscalatingTicketId(null);
      setFollowupNote('');
      setCardFeedback({ ticketId, type: 'success', text: res.message });
      onStatusMessage?.({ type: 'success', text: res.message });
      await onRefresh();
    } catch (err: any) {
      const msg = err.message || 'Failed to send follow-up';
      setCardFeedback({ ticketId, type: 'error', text: msg });
      onStatusMessage?.({ type: 'error', text: msg });
    } finally {
      setIsSubmittingEscalate(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Live Ticket Tracker</h3>
            <p className="text-xs text-slate-500">
              Monitor real-time assignment status, progress stages, and escalate delayed issues
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRefresh()}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh Status'}</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter('All')}
            className={`p-3 rounded-2xl border text-left transition-all ${
              statusFilter === 'All'
                ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/20'
                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
            }`}
          >
            <span className="text-[11px] font-semibold text-slate-500 block">Total Tickets</span>
            <span className="text-xl font-black text-slate-900">{counts.total}</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'Active' ? 'All' : 'Active')}
            className={`p-3 rounded-2xl border text-left transition-all ${
              statusFilter === 'Active'
                ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/20'
                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
            }`}
          >
            <span className="text-[11px] font-semibold text-slate-500 block">Open / Waiting</span>
            <span className="text-xl font-black text-blue-700">{counts.openOrWaiting}</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'In Progress' ? 'All' : 'In Progress')}
            className={`p-3 rounded-2xl border text-left transition-all ${
              statusFilter === 'In Progress'
                ? 'border-amber-500 bg-amber-50/80 ring-1 ring-amber-500/20'
                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
            }`}
          >
            <span className="text-[11px] font-semibold text-slate-500 block">In Progress</span>
            <span className="text-xl font-black text-amber-700">{counts.inProgress}</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'Resolved' ? 'All' : 'Resolved')}
            className={`p-3 rounded-2xl border text-left transition-all ${
              statusFilter === 'Resolved'
                ? 'border-emerald-500 bg-emerald-50/80 ring-1 ring-emerald-500/20'
                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
            }`}
          >
            <span className="text-[11px] font-semibold text-slate-500 block">Resolved / Closed</span>
            <span className="text-xl font-black text-emerald-700">{counts.resolvedOrClosed}</span>
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Ticket ID (e.g. TKT-5001), subject, or description..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          >
            <option value="All">All Categories</option>
            <option value="Billing">Billing</option>
            <option value="Network">Network</option>
            <option value="Plan">Plan</option>
            <option value="Device">Device</option>
            <option value="Other">Other</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          >
            <option value="All">All Statuses</option>
            <option value="Waiting">Waiting</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved / Closed</option>
            <option value="Closed">Closed Only</option>
          </select>
        </div>

        {/* Ticket Cards */}
        {tickets.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <MessageSquare className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-600">No support tickets raised yet.</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Submit a ticket on the left to track live support progress and resolution updates.
            </p>
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-600">No tickets match your current filters.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('All');
                setCategoryFilter('All');
              }}
              className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredTickets.map((t) => {
              const steps = getLifecycleStep(t);
              const assigned = isTicketAssigned(t);
              const isHighlighted = highlightedTicketId === t.ticket_id;
              const isActiveTicket = !['Resolved', 'Closed'].includes(t.status);
              const isEscalated = Boolean(t.is_escalated);
              const ageInfo = isActiveTicket ? getTicketAgeInfo(t.created_time) : { label: '', isDelayed: false };
              const showEscalateForm = escalatingTicketId === t.ticket_id;

              return (
                <div
                  key={t.ticket_id}
                  className={`p-5 rounded-2xl border bg-white transition-all shadow-xs ${
                    isHighlighted
                      ? 'border-blue-500 ring-2 ring-blue-500/20'
                      : isEscalated && isActiveTicket
                      ? 'border-rose-300'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md">
                        {t.ticket_id}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                        {t.category}
                      </span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${PRIORITY_STYLES[t.priority]}`}>
                        {t.priority} Priority
                      </span>
                      {isEscalated && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200">
                          <ArrowUpCircle className="w-3 h-3" /> Escalated
                        </span>
                      )}
                      {ageInfo.label && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded ${
                            ageInfo.isDelayed
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-slate-50 text-slate-600 border border-slate-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {ageInfo.label}
                          {ageInfo.isDelayed ? ' • Delayed' : ''}
                        </span>
                      )}
                    </div>

                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${STATUS_BADGE_STYLES[t.status]}`}>
                      {t.status}
                    </span>
                  </div>

                  {/* Subject & Description */}
                  <h4 className="text-sm font-bold text-slate-900 mb-1">{t.subject}</h4>
                  <p className="text-xs text-slate-600 mb-4 leading-relaxed">{t.description}</p>

                  {/* 4-Stage Visual Lifecycle Stepper */}
                  <div className="mb-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {steps.map((step, idx) => {
                        const isDone = step.state === 'done';
                        const isActive = step.state === 'active';
                        const isWaiting = step.state === 'waiting';

                        return (
                          <div key={step.label} className="flex items-start gap-2">
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold ${
                                isDone
                                  ? 'bg-emerald-600 text-white'
                                  : isActive
                                  ? 'bg-amber-500 text-white animate-pulse'
                                  : isWaiting
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : isActive ? (
                                <Clock className="w-3.5 h-3.5" />
                              ) : isWaiting ? (
                                <AlertCircle className="w-3.5 h-3.5" />
                              ) : (
                                idx + 1
                              )}
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`text-[11px] font-bold leading-tight ${
                                  isDone
                                    ? 'text-emerald-800'
                                    : isActive
                                    ? 'text-amber-800'
                                    : isWaiting
                                    ? 'text-purple-800'
                                    : 'text-slate-500'
                                }`}
                              >
                                {step.label}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate mt-0.5" title={step.time}>
                                {step.time}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Assignment Status (Privacy-Safe) & Notes */}
                  <div className="p-3.5 bg-slate-50/70 rounded-xl text-xs space-y-2.5 border border-slate-200/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {assigned ? (
                        <div className="flex items-center gap-2 text-emerald-800">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-semibold">
                            Assigned to Telecom Support Team ({t.category} Desk)
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-purple-800">
                          <UserCheck className="w-4 h-4 shrink-0" />
                          <span className="text-[11px] font-medium">
                            All matching specialists are currently occupied. Ticket is in the priority waiting queue.
                          </span>
                        </div>
                      )}

                      {isActiveTicket && (
                        <button
                          type="button"
                          onClick={() => {
                            if (showEscalateForm) {
                              setEscalatingTicketId(null);
                              setFollowupNote('');
                            } else {
                              setEscalatingTicketId(t.ticket_id);
                              setFollowupNote('');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>
                            {showEscalateForm
                              ? 'Cancel'
                              : isEscalated
                              ? 'Send Follow-Up'
                              : t.status === 'Waiting'
                              ? 'Escalate & Retry Assign'
                              : 'Taking Too Long? Escalate'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Inline Escalation / Follow-up Form */}
                    {showEscalateForm && isActiveTicket && (
                      <form
                        onSubmit={(e) => handleEscalateSubmit(e, t.ticket_id)}
                        className="p-3 bg-white rounded-xl border border-rose-200 space-y-2.5"
                      >
                        <p className="text-[11px] font-semibold text-rose-900">
                          {isEscalated
                            ? 'Send an additional follow-up message to our support team:'
                            : t.status === 'Waiting'
                            ? 'Escalate to High Priority & re-check specialist availability:'
                            : 'Escalate this ticket to High Priority and notify our support team:'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_FOLLOWUPS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setFollowupNote(preset)}
                              className="text-[10px] px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            required
                            minLength={3}
                            value={followupNote}
                            onChange={(e) => setFollowupNote(e.target.value)}
                            placeholder="Describe why this needs urgent attention..."
                            className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
                          />
                          <button
                            type="submit"
                            disabled={isSubmittingEscalate}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {isSubmittingEscalate
                                ? 'Sending...'
                                : isEscalated
                                ? 'Send Follow-Up'
                                : 'Escalate Now'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}

                    {cardFeedback?.ticketId === t.ticket_id && (
                      <div
                        className={`p-2.5 rounded-lg text-[11px] font-medium border ${
                          cardFeedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {cardFeedback.text}
                      </div>
                    )}

                    {/* Customer Follow-up History */}
                    {t.customer_followup && (
                      <div className="pt-2 border-t border-slate-200">
                        <span className="text-rose-700 block font-semibold text-[11px] uppercase mb-1">
                          Your Follow-Up / Escalation Notes
                        </span>
                        <p className="text-slate-700 bg-rose-50/60 p-2.5 rounded-lg border border-rose-200 whitespace-pre-line text-[11px]">
                          {t.customer_followup}
                        </p>
                      </div>
                    )}

                    {/* Resolution Notes */}
                    {t.resolution_notes ? (
                      <div className="pt-2.5 border-t border-slate-200">
                        <span className="text-slate-500 block font-semibold text-[11px] uppercase mb-1">
                          Support Resolution Notes
                        </span>
                        <p className="text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200 italic">
                          "{t.resolution_notes}"
                        </p>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-400 italic">
                        No diagnostic or resolution notes added yet.
                      </div>
                    )}
                  </div>

                  {/* Lifecycle Timestamps Footer */}
                  <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] text-slate-400 mt-3 pt-2.5 border-t border-slate-100">
                    <span>Created: {t.created_time}</span>
                    {t.assigned_time && <span>Assigned: {t.assigned_time}</span>}
                    {t.escalated_time && <span className="text-rose-600 font-medium">Escalated: {t.escalated_time}</span>}
                    {t.resolved_time && <span className="text-emerald-600 font-medium">Resolved: {t.resolved_time}</span>}
                    <span>Updated: {t.last_updated}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
