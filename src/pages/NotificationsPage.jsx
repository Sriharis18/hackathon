import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ArrowUpRight, Filter } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ROLES } from '../data/constants';
import { formatDateTime } from '../utilities/formatters';
import EmptyState from '../components/common/EmptyState';

const NOTIFICATION_TYPES = [
  'All',
  'New Request Assigned',
  'Approval Required',
  'Request Approved',
  'Request Rejected',
  'Department Task Completed',
  'Request Delayed',
  'Escalation Triggered',
  'Request Completed',
];

export default function NotificationsPage() {
  const { currentUser, notifications, markNotificationRead, markAllNotificationsRead } = useApp();
  const navigate = useNavigate();

  const [typeFilter, setTypeFilter] = useState('All');
  const [onlyUnread, setOnlyUnread] = useState(false);

  const visibleNotifications = useMemo(() => {
    const isAdmin = [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN].includes(currentUser?.role);
    return notifications.filter((n) => {
      if (!isAdmin && n.targetUserId !== currentUser?.id && n.targetRole !== currentUser?.role) {
        return false;
      }
      if (onlyUnread && n.read) return false;
      if (typeFilter !== 'All' && n.type !== typeFilter) return false;
      return true;
    });
  }, [notifications, currentUser, typeFilter, onlyUnread]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
            Real-Time Workflow Alerts
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#174D3B]" />
            Notification Centre
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Every approval, rejection, SLA delay, escalation, and completion triggers an actionable alert.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#F7F6F0] border border-[#E9E5D9] rounded-xl px-3 py-1.5">
            <Filter className="w-3.5 h-3.5 text-[#777E78]" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="text-xs bg-transparent focus:outline-none"
            >
              {NOTIFICATION_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => setOnlyUnread((u) => !u)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              onlyUnread
                ? 'bg-[#174D3B] text-white border-[#174D3B]'
                : 'bg-[#F7F6F0] text-[#252B27] border-[#E9E5D9]'
            }`}
          >
            Unread Only
          </button>
          <button
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E9F4ED] hover:bg-[#A8C8B5]/40 text-[#174D3B] text-xs font-semibold"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        </div>
      </div>

      {visibleNotifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications match your filter"
          description="You are all caught up on workflow activity."
        />
      ) : (
        <div className="space-y-3">
          {visibleNotifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.read
                  ? 'bg-[#E9F4ED]/65 border-[#A8C8B5] shadow-card'
                  : 'bg-white border-[#E9E5D9]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#22966B]" />}
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#174D3B]">
                    {n.type}
                  </span>
                  <span className="text-[11px] text-[#777E78]">• {formatDateTime(n.createdAt)}</span>
                </div>
                <h4 className="text-sm font-bold text-[#252B27]">{n.title}</h4>
                <p className="text-xs text-[#777E78]">{n.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!n.read && (
                  <button
                    onClick={() => markNotificationRead(n.id)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#E9E5D9] text-xs font-semibold text-[#252B27] hover:bg-[#F0EFE7]"
                  >
                    Mark Read
                  </button>
                )}
                {n.requestId && (
                  <button
                    onClick={() => {
                      markNotificationRead(n.id);
                      navigate(`/requests/${n.requestId}`);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#174D3B] text-white text-xs font-semibold hover:bg-[#113A2C]"
                  >
                    Open {n.requestId}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
