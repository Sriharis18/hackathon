import React, { useState, useMemo } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  GitBranch,
  CheckSquare,
  Briefcase,
  History,
  BarChart3,
  ShieldCheck,
  Users,
  Building2,
  Settings,
  Bell,
  Search,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ROLE_LABELS, ROLES } from '../data/constants';
import { hasRouteAccess } from '../utilities/permissions';
import { getInitials, formatDateTime } from '../utilities/formatters';
import BrandLogo from '../components/common/BrandLogo';
import Modal from '../components/common/Modal';
import { StatusBadge } from '../components/common/StatusBadge';

const NAV_ITEMS = [
  { path: '/overview', label: 'Overview', icon: LayoutDashboard },
  { path: '/my-requests', label: 'My Requests', icon: FileText },
  { path: '/create-request', label: 'Create Request', icon: PlusCircle },
  { path: '/workflows', label: 'All Workflows', icon: GitBranch },
  { path: '/approvals', label: 'Approvals', icon: CheckSquare },
  { path: '/department-tasks', label: 'Department Tasks', icon: Briefcase },
  { path: '/audit-logs', label: 'Execution History', icon: History },
  { path: '/analytics', label: 'Analytics & Insights', icon: BarChart3 },
  { path: '/policies', label: 'Policy Centre', icon: ShieldCheck },
  { path: '/employees', label: 'Employees', icon: Users },
  { path: '/departments', label: 'Departments', icon: Building2 },
  { path: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/overview': 'Executive & Role Overview',
  '/my-requests': 'My Requests',
  '/create-request': 'Create New Request',
  '/workflows': 'Workflow Engine',
  '/approvals': 'Approval Centre',
  '/department-tasks': 'Department Task Queue',
  '/audit-logs': 'Execution History & Audit Logs',
  '/analytics': 'Analytics & Bottleneck Detection',
  '/policies': 'Policy Management Centre',
  '/employees': 'Employee Directory',
  '/departments': 'Department Management',
  '/notifications': 'Notification Centre',
  '/settings': 'Platform Settings',
};

export default function AppLayout() {
  const {
    currentUser,
    loading,
    logout,
    requests,
    tasks,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    canUserActOnTask,
    resetDemoData,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const allowedNavItems = useMemo(() => {
    const isSuperAdmin = currentUser?.role === ROLES.SUPER_ADMIN;
    return NAV_ITEMS
      .filter((item) => hasRouteAccess(currentUser?.role, item.path))
      .map((item) => (
        isSuperAdmin && item.path === '/workflows'
          ? { ...item, label: 'Overall Request Track' }
          : item
      ));
  }, [currentUser?.role]);

  // Badge counts for Approvals & Notifications
  const pendingApprovalCount = useMemo(() => {
    if (!currentUser) return 0;
    return tasks.filter((t) => {
      if (t.taskType !== 'approval') return false;
      const req = requests.find((r) => r.id === t.requestId);
      return canUserActOnTask(t, req);
    }).length;
  }, [tasks, requests, currentUser, canUserActOnTask]);

  const userNotifications = useMemo(() => {
    if (!currentUser) return [];
    if ([ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN].includes(currentUser.role)) {
      return notifications;
    }
    return notifications.filter(
      (n) => n.targetUserId === currentUser.id || n.targetRole === currentUser.role
    );
  }, [notifications, currentUser]);

  const unreadCount = userNotifications.filter((n) => !n.read).length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return requests
      .filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.requesterName.toLowerCase().includes(q) ||
          r.currentDepartment.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [searchQuery, requests]);

  const currentPageTitle = location.pathname.startsWith('/requests/')
    ? `Request Tracking • ${location.pathname.split('/')[2]}`
    : (currentUser?.role === ROLES.SUPER_ADMIN && location.pathname === '/workflows'
      ? 'Overall Request Track'
      : ROUTE_TITLES[location.pathname] || 'FlowPilot AI');

  const renderNavLinks = (onClickItem) => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {allowedNavItems.map((item) => {
        const Icon = item.icon;
        const badge = item.path === '/approvals' && pendingApprovalCount > 0 ? pendingApprovalCount : null;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onClickItem}
            className={({ isActive }) =>
              `flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#174D3B] text-[#F7F6F0] shadow-sm'
                  : 'text-[#252B27]/80 hover:bg-[#E9F4ED] hover:text-[#174D3B]'
              }`
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </div>
            {!sidebarCollapsed && badge && (
              <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#E89A55] text-white">
                {badge}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F6F0] text-[#252B27]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#F0EFE7] border-r border-[#E9E5D9] transition-all duration-200 shrink-0 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E9E5D9]">
          <BrandLogo collapsed={sidebarCollapsed} />
          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[#777E78] hover:text-[#174D3B] hover:bg-[#E9E5D9]/60 transition-colors"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {renderNavLinks()}

        {!sidebarCollapsed && (
          <div className="p-3 m-3 rounded-2xl bg-white/80 border border-[#E9E5D9]">
            <p className="text-[11px] font-semibold text-[#174D3B]">Meridian Components</p>
            <p className="text-[11px] text-[#777E78] mt-0.5">
              Signed in as <span className="font-medium text-[#252B27]">{ROLE_LABELS[currentUser?.role]}</span>
            </p>
            <p className="text-[10px] text-[#777E78] mt-1">Simulated Demo Session</p>
          </div>
        )}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-[#252B27]/45"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-72 bg-[#F0EFE7] border-r border-[#E9E5D9] flex flex-col h-full"
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-[#E9E5D9]">
                <BrandLogo />
                <button
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[#777E78] hover:text-[#252B27]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderNavLinks(() => setMobileDrawerOpen(false))}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white/90 backdrop-blur-sm border-b border-[#E9E5D9] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[#252B27] hover:bg-[#F0EFE7]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#777E78]">
                <span>FlowPilot AI</span>
                <span>/</span>
                <span className="text-[#22966B] font-medium truncate">{currentUser?.department}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-[#252B27] truncate font-display">
                {currentPageTitle}
              </h1>
            </div>
          </div>

          {/* Global Search */}
          <div className="hidden md:block relative w-72 lg:w-96">
            <div className="relative">
              <Search className="w-4 h-4 text-[#777E78] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search requests by ID, title, employee, dept..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white transition-all"
              />
            </div>

            {searchFocused && searchQuery.trim() && (
              <div className="absolute left-0 right-0 mt-2 bg-white border border-[#E9E5D9] rounded-2xl shadow-elevated overflow-hidden z-40">
                {searchResults.length === 0 ? (
                  <p className="p-4 text-xs text-[#777E78] text-center">No matching workflows found.</p>
                ) : (
                  <div className="divide-y divide-[#F0EFE7]">
                    {searchResults.map((req) => (
                      <button
                        key={req.id}
                        onMouseDown={() => {
                          navigate(`/requests/${req.id}`);
                          setSearchQuery('');
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-[#F7F6F0] flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#252B27] truncate">
                            <span className="font-mono text-[#174D3B] mr-1.5">{req.id}</span>
                            {req.title}
                          </p>
                          <p className="text-[11px] text-[#777E78]">
                            {req.requesterName} • {req.currentDepartment}
                          </p>
                        </div>
                        <StatusBadge status={req.status} size="xs" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Help */}
            <button
              onClick={() => setHelpOpen(true)}
              className="p-2 rounded-xl text-[#777E78] hover:text-[#174D3B] hover:bg-[#E9F4ED] transition-colors"
              title="Platform Guide"
            >
              <HelpCircle className="w-5 h-5" />
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-xl text-[#777E78] hover:text-[#174D3B] hover:bg-[#E9F4ED] transition-colors"
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E89A55] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-[#E9E5D9] rounded-2xl shadow-elevated z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E9E5D9] flex items-center justify-between bg-[#F7F6F0]">
                    <span className="text-xs font-bold text-[#252B27]">
                      Notifications ({unreadCount} unread)
                    </span>
                    <button
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-semibold text-[#22966B] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F0EFE7]">
                    {userNotifications.slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.requestId) navigate(`/requests/${n.requestId}`);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-[#F7F6F0] transition-colors ${
                          !n.read ? 'bg-[#E9F4ED]/45' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase text-[#174D3B]">{n.type}</span>
                          <span className="text-[10px] text-[#777E78]">{formatDateTime(n.createdAt)}</span>
                        </div>
                        <p className="text-xs font-semibold text-[#252B27] mt-0.5">{n.title}</p>
                        <p className="text-[11px] text-[#777E78] line-clamp-2 mt-0.5">{n.message}</p>
                      </button>
                    ))}
                  </div>
                  <div className="p-2.5 bg-[#F7F6F0] border-t border-[#E9E5D9] text-center">
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/notifications');
                      }}
                      className="text-xs font-semibold text-[#174D3B] hover:underline"
                    >
                      Open Notification Centre →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-xl border border-[#E9E5D9] bg-[#F7F6F0] hover:bg-[#E9F4ED]/60 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-[#174D3B] text-[#F7F6F0] text-xs font-bold flex items-center justify-center">
                  {getInitials(currentUser?.name)}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-bold text-[#252B27]">{currentUser?.name}</p>
                  <p className="text-[10px] text-[#22966B] font-semibold">
                    {ROLE_LABELS[currentUser?.role]} • {currentUser?.department}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#777E78]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E9E5D9] rounded-2xl shadow-elevated z-40 overflow-hidden">
                  <div className="px-4 py-3 bg-[#F7F6F0] border-b border-[#E9E5D9]">
                    <p className="text-xs font-bold text-[#252B27]">{currentUser?.name}</p>
                    <p className="text-[11px] text-[#777E78] truncate">{currentUser?.email}</p>
                    <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-semibold rounded-md bg-[#E9F4ED] text-[#174D3B]">
                      {ROLE_LABELS[currentUser?.role]} ({currentUser?.department})
                    </span>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-[#F7F6F0] text-[#252B27]"
                    >
                      <Settings className="w-4 h-4 text-[#777E78]" />
                      Settings & Preferences
                    </button>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        resetDemoData();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-xl hover:bg-[#F7F6F0] text-[#252B27]"
                    >
                      <RotateCcw className="w-4 h-4 text-[#777E78]" />
                      Reset Demo Database
                    </button>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                        navigate('/login');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl hover:bg-[#E58B83]/20 text-[#8E2A23]"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {loading && (
            <div className="mb-4 px-4 py-2 rounded-xl bg-[#E9F4ED] border border-[#A8C8B5] text-xs font-semibold text-[#174D3B] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#22966B] animate-ping" />
              Synchronizing latest workflows from database...
            </div>
          )}
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* Help Modal */}
      <Modal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="FlowPilot AI — Demo Platform Guide"
        subtitle="The Unseen Machinery: Where Intent Goes to Wait"
      >
        <div className="space-y-3 text-xs text-[#252B27] leading-relaxed">
          <div className="p-3 rounded-xl bg-[#E9F4ED] border border-[#A8C8B5]/60 text-[#174D3B]">
            <strong>Frontend Demo Mode:</strong> All workflow states, policy evaluations, approvals, and audit logs persist in browser <code>localStorage</code> and synchronize across all 10 role accounts.
          </div>
          <p>
            <strong>1. Submit a Request:</strong> Use Natural Language AI Analysis or the Structured Form in <em>Create Request</em>. Policies automatically route your request through required departments.
          </p>
          <p>
            <strong>2. Role-Based Execution:</strong> Sign in as Manager, IT, Procurement, Finance, HR, Operations, or Management to approve or complete active steps in <em>Approvals</em> or <em>Department Tasks</em>.
          </p>
          <p>
            <strong>3. Live Tracking & Audit:</strong> Open any Request ID (e.g. <code>FLW-2026-001</code>) to see live stage progression, policy reasons, SLA delays, and immutable execution history.
          </p>
        </div>
      </Modal>
    </div>
  );
}
