import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { Radio, Bell, LogOut, User as UserIcon, Shield, Headphones, UserCheck, RefreshCw } from 'lucide-react';

interface NavbarProps {
  onToggleNotifications: () => void;
  unreadCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleNotifications, unreadCount }) => {
  const { user, logout, switchDemoRole, refreshUser } = useAuth();
  const [isSwitching, setIsSwitching] = useState(false);

  const handleRoleSwitch = async (role: UserRole) => {
    setIsSwitching(true);
    try {
      await switchDemoRole(role);
    } finally {
      setIsSwitching(false);
    }
  };

  const getRoleBadge = (role?: UserRole) => {
    switch (role) {
      case 'Administrator':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
            <Shield className="w-3.5 h-3.5" /> Administrator
          </span>
        );
      case 'Support Agent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <Headphones className="w-3.5 h-3.5" /> Support Agent
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            <UserCheck className="w-3.5 h-3.5" /> Customer
          </span>
        );
    }
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-slate-900 tracking-tight">Telecom Support Portal</span>
                
              </div>
              
            </div>
          </div>

          {/* Quick Demo Role Switcher */}
          <div className="hidden md:flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
            <span className="text-xs font-medium text-slate-500 px-2 flex items-center gap-1">
              Demo Switch:
            </span>
            <button
              onClick={() => handleRoleSwitch('Customer')}
              disabled={isSwitching || user?.role === 'Customer'}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all ${
                user?.role === 'Customer'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer
            </button>
            <button
              onClick={() => handleRoleSwitch('Support Agent')}
              disabled={isSwitching || user?.role === 'Support Agent'}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all ${
                user?.role === 'Support Agent'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Agent
            </button>
            <button
              onClick={() => handleRoleSwitch('Administrator')}
              disabled={isSwitching || user?.role === 'Administrator'}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-all ${
                user?.role === 'Administrator'
                  ? 'bg-white text-purple-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admin
            </button>
          </div>

          {/* User profile & actions */}
          <div className="flex items-center gap-3">
            {user ? (
              <>
                {/* Notification Bell */}
                <button
                  onClick={onToggleNotifications}
                  title="Notifications & Alerts"
                  className="relative p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {/* Refresh state button */}
                <button
                  onClick={() => refreshUser()}
                  title="Refresh account data"
                  className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>

                {/* Role Pill */}
                <div className="hidden sm:block">
                  {getRoleBadge(user.role)}
                </div>

                {/* User info */}
                <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="hidden lg:block text-left text-xs">
                    <p className="font-semibold text-slate-900 leading-tight">{user.name}</p>
                    <p className="text-slate-500 font-mono text-[11px]">{user.customer_id}</p>
                  </div>
                </div>

                {/* Logout Button */}
                <button
                  onClick={logout}
                  title="Logout"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors ml-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </>
            ) : (
              <span className="text-xs text-slate-500">Not logged in</span>
            )}
          </div>

        </div>
      </div>
    </header>
  );
};
