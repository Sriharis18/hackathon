import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, CheckCircle2, ArrowUpRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ADMIN_ROLES, ROLE_TO_DEPARTMENT, ROLES } from '../data/constants';
import { StatusBadge, PriorityBadge } from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import { formatDateTime, formatCurrency } from '../utilities/formatters';

export default function DepartmentTasksPage() {
  const { currentUser, tasks, requests, canUserActOnTask, canUserClaimTask, claimTask, approveOrCompleteTask } = useApp();
  const navigate = useNavigate();

  const [filterMode, setFilterMode] = useState('active');
  const [notes, setNotes] = useState({});

  const visibleTasks = useMemo(() => {
    const isAdmin = ADMIN_ROLES.includes(currentUser?.role);
    const deptName =
      currentUser?.role === ROLES.MANAGER
        ? 'Reporting Manager'
        : ROLE_TO_DEPARTMENT[currentUser?.role] || currentUser?.department;

    return tasks
      .filter((t) => {
        if (!isAdmin && t.department !== deptName && t.assignedUserId !== currentUser?.id) {
          return false;
        }
        if (filterMode === 'active') {
          return ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status);
        }
        if (filterMode === 'completed') {
          return t.status === 'Completed' || t.status === 'Rejected';
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [tasks, currentUser, filterMode]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
            Department Execution Queue
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-[#174D3B]" />
            Department Tasks ({visibleTasks.length})
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Execute assigned department verifications, procurements, HR updates, and operational tasks.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#F0EFE7] border border-[#E9E5D9]">
          {[
            { key: 'active', label: 'Actionable' },
            { key: 'completed', label: 'Completed' },
            { key: 'all', label: 'All Tasks' },
          ].map((m) => (
            <button
              key={m.key}
              onClick={() => setFilterMode(m.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filterMode === m.key ? 'bg-[#174D3B] text-white' : 'text-[#777E78] hover:text-[#252B27]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {visibleTasks.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No department tasks in this view"
          description="Switch to All Tasks or Completed to review past departmental executions."
        />
      ) : (
        <div className="space-y-3">
          {visibleTasks.map((task) => {
            const req = requests.find((r) => r.id === task.requestId);
            if (!req) return null;
            const canAct = canUserActOnTask(task, req);
            const canClaim = canUserClaimTask(task);

            return (
              <div
                key={task.id}
                className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold bg-[#F0EFE7] px-2 py-0.5 rounded text-[#777E78]">
                        {task.id}
                      </span>
                      <button
                        onClick={() => navigate(`/requests/${req.id}`)}
                        className="font-mono text-xs font-bold text-[#174D3B] hover:underline inline-flex items-center gap-1"
                      >
                        {req.id}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-semibold text-[#174D3B] bg-[#E9F4ED] px-2 py-0.5 rounded-md">
                        {task.department}
                      </span>
                      {task.parallelGroup && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F5D98B]/50 text-[#7A5413]">
                          Parallel
                        </span>
                      )}
                      {task.assignmentMode === 'department_queue' && !task.claimedBy && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F0EFE7] text-[#174D3B] border border-[#A8C8B5]">
                          Queue (Unclaimed)
                        </span>
                      )}
                      <PriorityBadge priority={task.priority} />
                      <StatusBadge status={task.status} size="xs" />
                    </div>
                    <h3 className="text-sm font-bold text-[#252B27] mt-1.5">
                      {task.title} — <span className="font-normal text-[#777E78]">{req.title}</span>
                    </h3>
                    <p className="text-xs text-[#777E78] mt-0.5">{task.description}</p>
                  </div>

                  <div className="text-right text-xs">
                    {req.amount > 0 && (
                      <p className="font-bold text-[#174D3B]">{formatCurrency(req.amount)}</p>
                    )}
                    <p className="text-[#777E78]">
                      {task.claimedByName ? `Claimed: ${task.claimedByName}` : `Assignee: ${task.assignedUserName}`}
                    </p>
                    <p className="text-[11px] text-[#777E78]">Due: {formatDateTime(task.dueAt)}</p>
                  </div>
                </div>

                {(canAct || canClaim) && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-[#F0EFE7]">
                    {canAct && (
                      <input
                        type="text"
                        placeholder="Add completion or verification note..."
                        value={notes[task.id] || ''}
                        onChange={(e) => setNotes((p) => ({ ...p, [task.id]: e.target.value }))}
                        className="flex-1 text-xs px-3 py-2 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                      />
                    )}
                    {canClaim && (
                      <button
                        onClick={() => claimTask(task.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#22966B] hover:bg-[#197553] text-white text-xs font-semibold shrink-0"
                      >
                        Claim from Queue
                      </button>
                    )}
                    {canAct && (
                      <button
                        onClick={() => approveOrCompleteTask(task.id, notes[task.id] || '')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {task.taskType === 'approval' ? 'Approve & Advance' : 'Complete Task'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
