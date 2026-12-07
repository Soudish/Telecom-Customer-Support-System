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
import { Radio } from 'lucide-react';

const MainContent: React.FC = () => {
  const { user, isLoading } = useAuth();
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

        <footer className="bg-white border-t border-slate-200 py-3 px-4 text-center">
          <p className="text-[11px] text-slate-400">
            Telecom Customer Support System • Software Engineering Term Work by Soudish Laha
          </p>
        </footer>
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
