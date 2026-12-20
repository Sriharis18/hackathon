import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Search, ArrowRight, Eye, ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { StatusBadge, PriorityBadge } from '../components/common/StatusBadge';
import WorkflowTimeline from '../components/common/WorkflowTimeline';
import EmptyState from '../components/common/EmptyState';
import { computeRequestProgress } from '../services/workflowEngine';
import { formatCurrency, formatDate } from '../utilities/formatters';
import { REQUEST_CATEGORIES, ROLES } from '../data/constants';

export default function WorkflowsPage() {
  const { requests, tasks, currentUser } = useApp();
  const isSuperAdmin = currentUser?.role === ROLES.SUPER_ADMIN;
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [expandedId, setExpandedId] = useState(requests[0]?.id || null);

  const statusSummary = useMemo(() => ({
    all: requests.length,
    active: requests.filter((r) => !['Completed', 'Rejected'].includes(r.status)).length,
    delayed: requests.filter((r) => ['Delayed', 'Escalated'].includes(r.status)).length,
    completed: requests.filter((r) => r.status === 'Completed').length,
    rejected: requests.filter((r) => r.status === 'Rejected').length,
  }), [requests]);

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter === 'ACTIVE_ONLY') {
        if (['Completed', 'Rejected'].includes(r.status)) return false;
      } else if (statusFilter === 'DELAYED_ONLY') {
        if (!['Delayed', 'Escalated'].includes(r.status)) return false;
      } else if (statusFilter !== 'All' && r.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      const q = search.trim().toLowerCase();
      if (q) {
        return (
          r.id.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.requesterName.toLowerCase().includes(q) ||
          r.currentDepartment.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, search, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
              {isSuperAdmin ? 'Enterprise Request Oversight' : 'Central Workflow Engine'}
            </span>
            <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-[#174D3B]" />
              {isSuperAdmin ? `Overall Request Track (${filtered.length})` : `All Active & Historical Workflows (${filtered.length})`}
            </h2>
            <p className="text-xs text-[#777E78] mt-0.5">
              {isSuperAdmin
                ? 'Track every incoming company request across all departments, live approval stages, SLAs, and completion status.'
                : 'Inspect conditional multi-department routing, task ownership, SLAs, and live step progression.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777E78] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, title, owner..."
              className="pl-8 pr-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
          >
            <option value="All">All Categories</option>
            {REQUEST_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
          >
            <option value="All">All Statuses</option>
            <option value="ACTIVE_ONLY">In Flight (Active)</option>
            <option value="DELAYED_ONLY">Delayed / Escalated</option>
            <option value="Pending Approval">Pending Approval</option>
            <option value="Waiting for Department">Waiting for Department</option>
            <option value="In Progress">In Progress</option>
            <option value="Delayed">Delayed</option>
            <option value="Escalated">Escalated</option>
            <option value="Completed">Completed</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
        </div>

        {/* Quick Status Tracking Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F0EFE7]">
          {[
            { key: 'All', label: `All Requests (${statusSummary.all})` },
            { key: 'ACTIVE_ONLY', label: `In Flight (${statusSummary.active})` },
            { key: 'DELAYED_ONLY', label: `Delayed / Escalated (${statusSummary.delayed})` },
            { key: 'Completed', label: `Completed (${statusSummary.completed})` },
            { key: 'Rejected', label: `Rejected (${statusSummary.rejected})` },
          ].map((pill) => (
            <button
              key={pill.key}
              onClick={() => setStatusFilter(pill.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                statusFilter === pill.key
                  ? 'bg-[#174D3B] text-white border-[#174D3B]'
                  : 'bg-[#F7F6F0] text-[#252B27] border-[#E9E5D9] hover:bg-[#E9F4ED]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No workflows match your filters"
          description="Try broadening your status or category selection."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((req) => {
            const reqTasks = tasks
              .filter((t) => t.requestId === req.id)
              .sort((a, b) => a.stepOrder - b.stepOrder);
            const progress = req.status === 'Completed' ? 100 : computeRequestProgress(reqTasks);
            const isExpanded = expandedId === req.id;

            return (
              <div
                key={req.id}
                className="bg-white border border-[#E9E5D9] rounded-2xl shadow-card overflow-hidden transition-all"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#174D3B] bg-[#E9F4ED] px-2 py-0.5 rounded-md">
                        {req.id}
                      </span>
                      <span className="text-xs font-medium text-[#777E78]">{req.category}</span>
                      <PriorityBadge priority={req.priority} />
                      <StatusBadge status={req.status} size="xs" />
                    </div>
                    <h3 className="text-base font-bold text-[#252B27]">{req.title}</h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#777E78]">
                      <span>Requester: <strong className="text-[#252B27]">{req.requesterName}</strong></span>
                      <span>• Current: <strong className="text-[#174D3B]">{req.currentDepartment}</strong> ({req.currentAssigneeName})</span>
                      <span>• Submitted: {formatDate(req.createdAt)}</span>
                      {req.amount > 0 && (
                        <span className="font-bold text-[#252B27]">• {formatCurrency(req.amount)}</span>
                      )}
                    </div>

                    {/* Mini Step Chain */}
                    <div className="flex flex-wrap items-center gap-1 pt-1.5">
                      {reqTasks.map((t, idx) => (
                        <React.Fragment key={t.id}>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              t.status === 'Completed'
                                ? 'bg-[#E9F4ED] text-[#174D3B] border-[#A8C8B5]'
                                : t.status === 'Rejected'
                                ? 'bg-[#E58B83]/20 text-[#8E2A23] border-[#E58B83]/50'
                                : ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status)
                                ? 'bg-[#F5D98B]/50 text-[#7A5413] border-[#E89A55]/50'
                                : 'bg-[#F7F6F0] text-[#777E78] border-[#E9E5D9]'
                            }`}
                          >
                            {t.department}
                          </span>
                          {idx < reqTasks.length - 1 && <ArrowRight className="w-3 h-3 text-[#777E78]" />}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="w-28">
                      <div className="flex justify-between text-[11px] font-semibold mb-1">
                        <span className="text-[#777E78]">Progress</span>
                        <span className="text-[#174D3B]">{progress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#F0EFE7]">
                        <div className="h-full rounded-full bg-[#22966B]" style={{ width: `${progress}%` }} />
                      </div>
                    </div>

                    <button
                      onClick={() => navigate(`/requests/${req.id}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F0EFE7] hover:bg-[#174D3B] hover:text-white text-xs font-semibold transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Track Request
                    </button>

                    <button
                      onClick={() => setExpandedId(isExpanded ? null : req.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#E9F4ED] text-[#174D3B] text-xs font-semibold"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      {isExpanded ? 'Hide Steps' : 'Inspect Steps'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-4 bg-[#F7F6F0] border-t border-[#E9E5D9]">
                    <WorkflowTimeline request={req} tasks={reqTasks} />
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
