import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, User, Bell, Building2, Clock, RotateCcw, LogOut, Palette } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ROLE_LABELS } from '../data/constants';

export default function SettingsPage() {
  const { currentUser, settings, updateSettings, resetDemoData, logout } = useApp();
  const navigate = useNavigate();

  const [companyForm, setCompanyForm] = useState(settings.company);
  const [notifPrefs, setNotifPrefs] = useState(settings.notifications);

  const handleSaveCompany = (e) => {
    e.preventDefault();
    updateSettings('company', companyForm);
  };

  const handleToggleNotif = (key) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    updateSettings('notifications', next);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
          Workspace & Platform Configuration
        </span>
        <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#174D3B]" />
          Settings & Preferences
        </h2>
      </div>

      {/* Profile Summary */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
        <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
          <User className="w-4 h-4 text-[#22966B]" />
          Active Demo Profile
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
            <span className="text-[10px] uppercase text-[#777E78] block">Full Name</span>
            <span className="font-bold text-[#252B27]">{currentUser?.name}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
            <span className="text-[10px] uppercase text-[#777E78] block">Email</span>
            <span className="font-bold text-[#252B27]">{currentUser?.email}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
            <span className="text-[10px] uppercase text-[#777E78] block">Role</span>
            <span className="font-bold text-[#174D3B]">{ROLE_LABELS[currentUser?.role]}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
            <span className="text-[10px] uppercase text-[#777E78] block">Department</span>
            <span className="font-bold text-[#252B27]">{currentUser?.department}</span>
          </div>
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-3">
        <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#22966B]" />
          Notification Preferences
        </h3>
        {[
          { key: 'browserToasts', label: 'Show instant toast notifications for workflow transitions' },
          { key: 'slaReminders', label: 'Enable 4-hour SLA reminder alerts' },
          { key: 'escalationAlerts', label: 'Receive executive escalation notifications' },
          { key: 'emailDigest', label: 'Daily simulated summary digest' },
        ].map((item) => (
          <label key={item.key} className="flex items-center justify-between p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-xs cursor-pointer">
            <span className="font-medium text-[#252B27]">{item.label}</span>
            <input
              type="checkbox"
              checked={Boolean(notifPrefs[item.key])}
              onChange={() => handleToggleNotif(item.key)}
              className="rounded text-[#174D3B] focus:ring-[#22966B]"
            />
          </label>
        ))}
      </div>

      {/* Company & SLA Settings */}
      <form onSubmit={handleSaveCompany} className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
        <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#22966B]" />
          Company Information & SLA Configuration
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Company Name</label>
            <input
              type="text"
              value={companyForm.name}
              onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Headquarters</label>
            <input
              type="text"
              value={companyForm.headquarters}
              onChange={(e) => setCompanyForm({ ...companyForm, headquarters: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#777E78]" /> Default Approval SLA (Hours)
            </label>
            <input
              type="number"
              min="1"
              value={companyForm.defaultSlaHours}
              onChange={(e) => setCompanyForm({ ...companyForm, defaultSlaHours: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Auto-Reminder Interval (Hours)</label>
            <input
              type="number"
              min="1"
              value={companyForm.autoReminderHours}
              onChange={(e) => setCompanyForm({ ...companyForm, autoReminderHours: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold">
            Save Configuration
          </button>
        </div>
      </form>

      {/* Theme & Demo Controls */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#22966B]" />
            Forest & Warm Ivory Enterprise Theme
          </h3>
          <p className="text-xs text-[#777E78]">
            Demo data is stored locally in your browser. Reset anytime to restore Nexora Technologies initial state.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={resetDemoData}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F0EFE7] hover:bg-[#E9E5D9] text-[#252B27] text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Data
          </button>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E58B83]/25 hover:bg-[#E58B83]/45 text-[#8E2A23] text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
