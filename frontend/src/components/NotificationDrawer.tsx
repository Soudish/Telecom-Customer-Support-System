import React from 'react';
import { NotificationLog } from '../types';
import { api } from '../api/client';
import { X, Bell, CheckCircle2, AlertTriangle, XCircle, RotateCcw, Mail, Smartphone } from 'lucide-react';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationLog[];
  onRefresh: () => void;
  customerId?: string;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  onRefresh,
  customerId,
}) => {
  if (!isOpen) return null;

  const handleMarkAllRead = async () => {
    if (!customerId) return;
    try {
      await api.markNotificationsRead(customerId);
      onRefresh();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRetry = async (notificationId: string) => {
    try {
      await api.retryNotification(notificationId);
      alert('Alert retry dispatched successfully.');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Failed to retry notification');
    }
  };

  const getStatusBadge = (status: string, retries: number) => {
    switch (status) {
      case 'Delivered':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Delivered
          </span>
        );
      case 'Retrying':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
            <AlertTriangle className="w-3 h-3 text-amber-600" /> Retrying ({retries}/3)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
            <XCircle className="w-3 h-3 text-rose-600" /> Failed (Attempt {retries}/3)
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/40 backdrop-blur-xs flex justify-end transition-opacity">
      <div className="w-full max-w-md bg-white shadow-2xl h-full flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Notifications & Alerts</h3>
              <p className="text-xs text-slate-500">Real-Time Delivery Log</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-4 py-2 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>{notifications.length} alerts logged</span>
          {customerId && notifications.some((n) => n.is_read === 0) && (
            <button
              onClick={handleMarkAllRead}
              className="text-blue-600 font-medium hover:underline"
            >
              Mark all as read
            </button>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Bell className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No notification alerts recorded yet.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.notification_id}
                className={`p-3.5 rounded-xl border transition-all ${
                  n.is_read === 0
                    ? 'bg-blue-50/50 border-blue-200 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <span className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
                    {n.alert_type}
                  </span>
                  {getStatusBadge(n.delivery_status, n.retry_count)}
                </div>

                <p className="text-xs text-slate-700 leading-relaxed mb-2.5">
                  {n.message_text}
                </p>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      {n.channel === 'Email' ? (
                        <Mail className="w-3 h-3 text-slate-400" />
                      ) : n.channel === 'SMS' ? (
                        <Smartphone className="w-3 h-3 text-slate-400" />
                      ) : (
                        <>
                          <Mail className="w-3 h-3 text-slate-400" />
                          <Smartphone className="w-3 h-3 text-slate-400" />
                        </>
                      )}
                      {n.channel}
                    </span>
                    <span>•</span>
                    <span>{n.sent_time}</span>
                  </div>

                  {/* Retry action if failed and retry_count < 3 */}
                  {n.delivery_status !== 'Delivered' && n.retry_count < 3 && (
                    <button
                      onClick={() => handleRetry(n.notification_id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 px-2 py-0.5 rounded transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 text-center text-[11px] text-slate-500">
          Alerts automatically retry up to 3 times on delivery failure.
        </div>
      </div>
    </div>
  );
};
