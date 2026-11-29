import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { AuthModal } from './pages/Auth/AuthModal';
import { CustomerDashboard } from './pages/Customer/CustomerDashboard';
import { AgentDashboard } from './pages/Agent/AgentDashboard';
import { AdminDashboard } from './pages/Admin/AdminDashboard';
import { NotificationDrawer } from './components/NotificationDrawer';
import { AiChatWidget } from './components/AiChatWidget';
import { api } from './api/client';
import { NotificationLog } from './types';
import { Shield, Headphones, UserCheck, Radio } from 'lucide-react';

const MainContent: React.FC = () => {
  const { user, isLoading, switchDemoRole } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      if (user.role === 'Administrator') {
        const logs = await api.getNotificationAuditLog();
        setNotifications(logs);
      } else {
        const userNotifs = await api.getCustomerNotifications(user.customer_id);
        setNotifications(userNotifs);
      }
    } catch {
      // Ignore background notification fetch errors
    }
  };

  useEffect(() => {
    if (user) {
      loadNotifications();
      const interval = setInterval(loadNotifications, 12000);
      return () => clearInterval(interval);
    }
  }, [user]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto mb-3 animate-bounce">
            <Radio className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-700">Loading Telecom Support Portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-between">
        <AuthModal />
        
        {/* Quick Demo Credentials Footer Bar */}
        <div className="bg-white border-t border-slate-200 py-4 px-4 text-center">
          <p className="text-xs font-bold text-slate-700 mb-2">
            Instant Demo Sign-In (Click any role to test):
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => switchDemoRole('Customer')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" /> Customer (Rajesh Kumar)
            </button>
            <button
              onClick={() => switchDemoRole('Support Agent')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
            >
              <Headphones className="w-3.5 h-3.5" /> Billing Support Agent (Ananya)
            </button>
            <button
              onClick={() => switchDemoRole('Administrator')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" /> Administrator
            </button>
          </div>
          <p className="text-[11px] text-slate-400 mt-2">
            Telecom Customer Support System • Software Engineering Term Work by Soudish Laha (Roll 13000124127)
          </p>
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <div>
        <Navbar
          onToggleNotifications={() => setIsNotifOpen(!isNotifOpen)}
          unreadCount={unreadCount}
        />

        <main>
          {user.role === 'Administrator' && <AdminDashboard />}
          {user.role === 'Support Agent' && <AgentDashboard />}
          {user.role === 'Customer' && <CustomerDashboard />}
        </main>
      </div>

      {/* Notifications Drawer */}
      <NotificationDrawer
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        notifications={notifications}
        onRefresh={loadNotifications}
        customerId={user.customer_id}
      />

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-12 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4">
          <p className="font-semibold text-slate-700">Telecom Customer Support System</p>
          
          <p className="text-[10px] text-slate-400 mt-1">
            DFD Levels 0, 1, 2 Architecture • SQLite Data Stores D1 through D8 • 15-Minute Session Inactivity Timeout Active
          </p>
        </div>
      </footer>

      {/* Floating AI Support Assistant (Google Gemini) */}
      <AiChatWidget />
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <MainContent />
    </AuthProvider>
  );
}

export default App;
