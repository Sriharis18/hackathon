import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  FileCheck,
  Package,
  Laptop,
  Wallet,
  Building,
  Users,
  Crown,
  ArrowUpRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../../contexts/AppContext';
import { ROLES, APPROVED_VENDORS } from '../../data/constants';
import StatCard from '../../components/common/StatCard';
import { StatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import { formatCurrency, formatDateTime } from '../../utilities/formatters';

const ROLE_CONFIG = {
  [ROLES.MANAGER]: {
    deptName: 'Reporting Manager',
    badge: 'Engineering & Team Leadership',
    subtitle: 'Review direct report requests, verify sprint/workload impact, and authorise first-level approvals.',
    icon: Users,
  },
  [ROLES.HR]: {
    deptName: 'HR',
    badge: 'Human Resources & People Ops',
    subtitle: 'Manage leave balances, onboarding cohorts, and employee support workflows.',
    icon: Users,
  },
  [ROLES.IT]: {
    deptName: 'IT',
    badge: 'IT Infrastructure & Security',
    subtitle: 'Verify laptop specs, software access security posture, and hardware/VPN provisioning.',
    icon: Laptop,
  },
  [ROLES.PROCUREMENT]: {
    deptName: 'Procurement',
    badge: 'Strategic Procurement & Vendors',
    subtitle: 'Validate approved vendors, compare supplier quotes, issue Purchase Orders, and track deliveries.',
    icon: Package,
  },
  [ROLES.FINANCE]: {
    deptName: 'Finance',
    badge: 'Corporate Finance & Treasury',
    subtitle: 'Audit budget limits, review expenses, and authorise financial commitments (> ₹10,000).',
    icon: Wallet,
  },
  [ROLES.OPERATIONS]: {
    deptName: 'Operations',
    badge: 'Workplace & Business Operations',
    subtitle: 'Coordinate facilities, desk/badge allocation, corporate travel bookings, and asset handovers.',
    icon: Building,
  },
  [ROLES.MANAGEMENT]: {
    deptName: 'Management',
    badge: 'Executive Leadership & Senior Approver',
    subtitle: 'Authorise high-value capital expenditure (> ₹50,000), resolve escalations, and oversee department SLAs.',
    icon: Crown,
  },
};

export default function DepartmentDashboard() {
  const {
    currentUser,
    requests,
    tasks,
    users,
    departments,
    approveOrCompleteTask,
    rejectTask,
    requestClarification,
    canUserActOnTask,
    canUserClaimTask,
    claimTask,
    updateMyAvailability,
  } = useApp();
  const navigate = useNavigate();

  const config = ROLE_CONFIG[currentUser?.role] || ROLE_CONFIG[ROLES.MANAGER];
  const HeaderIcon = config.icon;

  const [commentByTask, setCommentByTask] = useState({});
  const [itChecks, setItChecks] = useState({});
  const [poSimByTask, setPoSimByTask] = useState({});
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [clarifyTarget, setClarifyTarget] = useState(null);
  const [clarifyText, setClarifyText] = useState('');

  // Relevant tasks for this department/role
  const deptTasks = useMemo(() => {
    return tasks.filter((t) => t.department === config.deptName);
  }, [tasks, config.deptName]);

  const activeTasks = useMemo(() => {
    return deptTasks.filter((t) =>
      ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status)
    );
  }, [deptTasks]);

  const completedTasks = useMemo(() => {
    return deptTasks.filter((t) => t.status === 'Completed' || t.status === 'Rejected');
  }, [deptTasks]);

  const teamEmployees = useMemo(() => {
    if (currentUser?.role === ROLES.MANAGER) {
      return users.filter((u) => u.managerId === currentUser.id);
    }
    return users.filter((u) => u.department === config.deptName);
  }, [users, currentUser, config.deptName]);

  // Role-specific requests list
  const relevantRequests = useMemo(() => {
    if (currentUser?.role === ROLES.MANAGEMENT) {
      return requests.filter((r) => r.amount > 50000 || r.status === 'Escalated');
    }
    if (currentUser?.role === ROLES.MANAGER) {
      const teamIds = new Set(teamEmployees.map((e) => e.id));
      return requests.filter((r) => teamIds.has(r.requesterId) || deptTasks.some((t) => t.requestId === r.id));
    }
    return requests.filter((r) => deptTasks.some((t) => t.requestId === r.id));
  }, [requests, deptTasks, currentUser?.role, teamEmployees]);

  // Performance chart data
  const chartData = useMemo(() => {
    if (currentUser?.role === ROLES.MANAGEMENT) {
      return departments.map((d) => ({
        name: d.name,
        Active: tasks.filter((t) => t.department === d.name && ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status)).length,
        Completed: tasks.filter((t) => t.department === d.name && t.status === 'Completed').length,
      }));
    }
    return [
      { name: 'Pending/Active', count: activeTasks.length },
      { name: 'Completed', count: deptTasks.filter((t) => t.status === 'Completed').length },
      { name: 'Delayed/Escalated', count: deptTasks.filter((t) => ['Delayed', 'Escalated'].includes(t.status)).length },
      { name: 'Waiting Upstream', count: deptTasks.filter((t) => t.status === 'Waiting').length },
    ];
  }, [currentUser?.role, departments, tasks, activeTasks.length, deptTasks]);

  const handleProcurementPoSim = (taskId, req) => {
    const poNumber = `PO-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    setPoSimByTask((prev) => ({
      ...prev,
      [taskId]: {
        poNumber,
        vendorApproved: APPROVED_VENDORS.includes(req?.vendor),
        quoteDelta: '-4.2% vs baseline',
      },
    }));
    toast.success(`Simulated Purchase Order ${poNumber} prepared`);
  };

  return (
    <div className="space-y-6">
      {/* Department Role Banner */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#174D3B] text-[#F7F6F0] flex items-center justify-center shrink-0">
              <HeaderIcon className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
                {config.badge}
              </span>
              <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5">
                {currentUser?.name} — {config.deptName} Workspace
              </h2>
              <p className="text-xs text-[#777E78] mt-1 max-w-2xl">{config.subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate('/approvals')}
              className="px-4 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold transition-colors"
            >
              Approval Centre ({activeTasks.filter((t) => t.taskType === 'approval').length})
            </button>
            <button
              onClick={() => navigate('/department-tasks')}
              className="px-4 py-2 rounded-xl bg-[#E9F4ED] hover:bg-[#A8C8B5]/40 text-[#174D3B] text-xs font-semibold transition-colors"
            >
              Full Task Queue
            </button>
          </div>
        </div>

        {/* Out-of-Office & Backup Delegate Bar */}
        <div className="pt-3 border-t border-[#F0EFE7] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#252B27]">
              <input
                type="checkbox"
                checked={Boolean(currentUser?.isOutOfOffice)}
                onChange={(e) => updateMyAvailability(e.target.checked, currentUser?.backupDelegateId)}
                className="rounded text-[#174D3B] focus:ring-[#22966B]"
              />
              <span>Out of Office (Auto-route new approvals to backup)</span>
            </label>
            {currentUser?.isOutOfOffice && (
              <span className="px-2 py-0.5 rounded-full bg-[#E89A55]/20 text-[#9A4815] font-bold text-[11px]">
                OOO Active
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#777E78] font-medium">Backup Delegate:</span>
            <select
              value={currentUser?.backupDelegateId || ''}
              onChange={(e) => updateMyAvailability(Boolean(currentUser?.isOutOfOffice), e.target.value || null)}
              className="px-3 py-1.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-xs font-medium text-[#252B27]"
            >
              <option value="">None (Use Dept Backup)</option>
              {users
                .filter((u) => u.active && u.id !== currentUser?.id && u.role !== ROLES.EMPLOYEE)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.department})
                  </option>
                ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Active Queue" value={activeTasks.length} subtitle={`Waiting on ${config.deptName}`} icon={Clock} accent="yellow" />
        <StatCard
          title="Completed Tasks"
          value={deptTasks.filter((t) => t.status === 'Completed').length}
          subtitle="Processed by this unit"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Delayed / Escalated"
          value={deptTasks.filter((t) => ['Delayed', 'Escalated'].includes(t.status)).length}
          subtitle="Requires urgent action"
          icon={AlertTriangle}
          accent="red"
        />
        <StatCard
          title={currentUser?.role === ROLES.MANAGEMENT ? 'High-Value Requests' : 'Related Workflows'}
          value={relevantRequests.length}
          subtitle="Visible to your role"
          icon={FileCheck}
          accent="forest"
        />
      </div>

      {/* Active Actionable Queue */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-[#252B27]">
              Actionable {config.deptName} Queue
            </h3>
            <p className="text-xs text-[#777E78]">
              Completing a task automatically activates the next eligible workflow stage and notifies the requester.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#E9F4ED] text-[#174D3B] text-xs font-bold">
            {activeTasks.length} Pending
          </span>
        </div>

        {activeTasks.length === 0 ? (
          <EmptyState
            title={`No pending tasks in ${config.deptName}`}
            description="All assigned workflow steps for your department are currently up to date."
          />
        ) : (
          <div className="space-y-4">
            {activeTasks.map((task) => {
              const req = requests.find((r) => r.id === task.requestId);
              if (!req) return null;
              const canAct = canUserActOnTask(task, req);
              const canClaim = canUserClaimTask(task);
              const poSim = poSimByTask[task.id];

              return (
                <div
                  key={task.id}
                  className="p-4 rounded-2xl border border-[#E9E5D9] bg-[#F7F6F0]/70 hover:border-[#A8C8B5] transition-all space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => navigate(`/requests/${req.id}`)}
                          className="font-mono text-xs font-bold text-[#174D3B] hover:underline flex items-center gap-1"
                        >
                          {req.id}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-semibold text-[#777E78]">• {req.category}</span>
                        {task.parallelGroup && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F5D98B]/50 text-[#7A5413]">
                            Parallel Check
                          </span>
                        )}
                        {task.assignmentMode === 'department_queue' && !task.claimedBy && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F0EFE7] text-[#174D3B] border border-[#A8C8B5]">
                            Queue (Unclaimed)
                          </span>
                        )}
                        <PriorityBadge priority={req.priority} />
                        <StatusBadge status={task.status} size="xs" />
                      </div>
                      <h4 className="text-sm font-bold text-[#252B27] mt-1">{req.title}</h4>
                      <p className="text-xs text-[#777E78] mt-0.5">
                        Requested by <strong className="text-[#252B27]">{req.requesterName}</strong> ({req.requesterDepartment}) • Step {task.stepOrder}: {task.title}
                      </p>
                    </div>
                    <div className="text-right">
                      {req.amount > 0 && (
                        <p className="text-base font-bold text-[#174D3B] font-display">{formatCurrency(req.amount)}</p>
                      )}
                      <p className="text-[11px] text-[#777E78]">SLA Due: {formatDateTime(task.dueAt)}</p>
                    </div>
                  </div>

                  <p className="text-xs text-[#252B27] bg-white border border-[#E9E5D9] rounded-xl p-3">
                    <strong>Justification:</strong> {req.businessJustification}
                  </p>

                  {/* Role-Specific Controls */}
                  {currentUser?.role === ROLES.IT && (
                    <div className="p-3 rounded-xl bg-[#E9F4ED]/60 border border-[#A8C8B5]/60 flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-[#174D3B] font-medium">
                        <input
                          type="checkbox"
                          checked={Boolean(itChecks[`${task.id}-sec`])}
                          onChange={(e) => setItChecks((p) => ({ ...p, [`${task.id}-sec`]: e.target.checked }))}
                          className="rounded text-[#174D3B]"
                        />
                        Security & SSO Compliance Verified
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer text-[#174D3B] font-medium">
                        <input
                          type="checkbox"
                          checked={Boolean(itChecks[`${task.id}-inv`])}
                          onChange={(e) => setItChecks((p) => ({ ...p, [`${task.id}-inv`]: e.target.checked }))}
                          className="rounded text-[#174D3B]"
                        />
                        Spare Inventory / License Pool Checked
                      </label>
                    </div>
                  )}

                  {currentUser?.role === ROLES.PROCUREMENT && (
                    <div className="p-3 rounded-xl bg-[#E9F4ED]/60 border border-[#A8C8B5]/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-semibold text-[#174D3B]">
                          Vendor: {req.vendor || 'Pending Selection'}
                        </span>
                        <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          APPROVED_VENDORS.includes(req.vendor)
                            ? 'bg-[#22966B]/20 text-[#174D3B]'
                            : 'bg-[#E89A55]/20 text-[#9A4815]'
                        }`}>
                          {APPROVED_VENDORS.includes(req.vendor) ? 'Approved Vendor' : 'Verify Vendor'}
                        </span>
                        {poSim && (
                          <span className="ml-2 font-mono font-bold text-[#174D3B]">
                            • Generated {poSim.poNumber} ({poSim.quoteDelta})
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleProcurementPoSim(task.id, req)}
                        className="px-3 py-1 rounded-lg bg-white border border-[#A8C8B5] text-[#174D3B] font-semibold hover:bg-[#E9F4ED]"
                      >
                        Simulate Quote & PO
                      </button>
                    </div>
                  )}

                  {(canAct || canClaim) && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      {canAct && (
                        <input
                          type="text"
                          placeholder={`Add ${config.deptName} verification / approval comment...`}
                          value={commentByTask[task.id] || ''}
                          onChange={(e) => setCommentByTask((p) => ({ ...p, [task.id]: e.target.value }))}
                          className="flex-1 text-xs px-3 py-2 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                        />
                      )}
                      <div className="flex flex-wrap gap-2">
                        {canClaim && (
                          <button
                            onClick={() => claimTask(task.id)}
                            className="px-4 py-2 rounded-xl bg-[#22966B] hover:bg-[#197553] text-white text-xs font-semibold transition-colors"
                          >
                            Claim from Queue
                          </button>
                        )}
                        {canAct && (
                          <>
                            <button
                              onClick={() =>
                                approveOrCompleteTask(
                                  task.id,
                                  commentByTask[task.id] || (poSim ? `PO ${poSim.poNumber} issued.` : ''),
                                  { poNumber: poSim?.poNumber || null }
                                )
                              }
                              className="px-4 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold transition-colors"
                            >
                              {task.taskType === 'approval' ? 'Approve' : 'Confirm Completion'}
                            </button>
                            <button
                              onClick={() => {
                                setClarifyTarget(task);
                                setClarifyText('');
                              }}
                              className="px-3 py-2 rounded-xl bg-[#F5D98B]/60 hover:bg-[#F5D98B] text-[#7A5413] text-xs font-semibold"
                            >
                              Clarify
                            </button>
                            <button
                              onClick={() => {
                                setRejectTarget(task);
                                setRejectReason('');
                              }}
                              className="px-3 py-2 rounded-xl bg-[#E58B83]/25 hover:bg-[#E58B83]/45 text-[#8E2A23] text-xs font-semibold"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Two-Column: Performance Chart & Team/History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">
            {currentUser?.role === ROLES.MANAGEMENT ? 'Company-Wide Department Load' : `${config.deptName} Task Breakdown`}
          </h3>
          <p className="text-xs text-[#777E78] mb-4">Live operational throughput from central workflow database</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              {currentUser?.role === ROLES.MANAGEMENT ? (
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#777E78' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777E78' }} />
                  <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                  <Bar dataKey="Completed" fill="#22966B" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Active" fill="#174D3B" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#777E78' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777E78' }} />
                  <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                  <Bar dataKey="count" name="Tasks" fill="#174D3B" radius={[6, 6, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27] mb-3">
            {currentUser?.role === ROLES.MANAGER ? 'Direct Reports & Team Members' : `Recent ${config.deptName} History`}
          </h3>
          {currentUser?.role === ROLES.MANAGER ? (
            <div className="space-y-2.5">
              {teamEmployees.map((emp) => (
                <div key={emp.id} className="flex items-center justify-between p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                  <div>
                    <p className="text-xs font-bold text-[#252B27]">{emp.name}</p>
                    <p className="text-[11px] text-[#777E78]">{emp.title} • {emp.location}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#174D3B] bg-[#E9F4ED] px-2.5 py-1 rounded-lg">
                    {requests.filter((r) => r.requesterId === emp.id).length} Requests
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {completedTasks.length === 0 ? (
                <p className="text-xs text-[#777E78]">No completed history yet.</p>
              ) : (
                completedTasks.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    onClick={() => navigate(`/requests/${t.requestId}`)}
                    className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] hover:border-[#A8C8B5] cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#252B27] truncate">
                        <span className="font-mono text-[#174D3B] mr-1.5">{t.requestId}</span>
                        {t.title}
                      </p>
                      <p className="text-[11px] text-[#777E78] truncate">{t.comments || 'Completed'}</p>
                    </div>
                    <StatusBadge status={t.status} size="xs" />
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reject & Clarify Modals */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Confirm Rejection"
        subtitle={rejectTarget ? `${rejectTarget.requestId} — ${rejectTarget.title}` : ''}
      >
        <div className="space-y-3">
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Mandatory rejection reason..."
            className="w-full text-xs p-3 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#B94A48]"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] text-xs font-semibold">
              Cancel
            </button>
            <button
              onClick={() => {
                if (rejectTask(rejectTarget.id, rejectReason)) setRejectTarget(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#B94A48] text-white text-xs font-semibold"
            >
              Reject & Stop Workflow
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(clarifyTarget)}
        onClose={() => setClarifyTarget(null)}
        title="Request Clarification"
        subtitle={clarifyTarget ? `${clarifyTarget.requestId} — ${clarifyTarget.title}` : ''}
      >
        <div className="space-y-3">
          <textarea
            rows={3}
            value={clarifyText}
            onChange={(e) => setClarifyText(e.target.value)}
            placeholder="Specify missing details or quote verification needed..."
            className="w-full text-xs p-3 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setClarifyTarget(null)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] text-xs font-semibold">
              Cancel
            </button>
            <button
              onClick={() => {
                if (requestClarification(clarifyTarget.id, clarifyText)) setClarifyTarget(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
            >
              Send Request
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
