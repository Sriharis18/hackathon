import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Eye,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import StatCard from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import { formatDate, formatCurrency } from '../../utilities/formatters';
import { REQUEST_CATEGORIES } from '../../data/constants';

export default function EmployeeDashboard() {
  const { currentUser, requests } = useApp();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');

  const myRequests = useMemo(
    () => requests.filter((r) => r.requesterId === currentUser?.id),
    [requests, currentUser?.id]
  );

  const stats = useMemo(() => {
    const total = myRequests.length;
    const pending = myRequests.filter(
      (r) => !['Completed', 'Rejected'].includes(r.status)
    ).length;
    const approvedOrCompleted = myRequests.filter(
      (r) => r.status === 'Completed' || r.status === 'Approved'
    ).length;
    const rejected = myRequests.filter((r) => r.status === 'Rejected').length;
    const clarification = myRequests.filter((r) => r.status === 'Clarification Requested').length;
    return { total, pending, approvedOrCompleted, rejected, clarification };
  }, [myRequests]);

  const filteredRequests = useMemo(() => {
    return myRequests
      .filter((r) => {
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
        const q = search.trim().toLowerCase();
        if (q) {
          return (
            r.id.toLowerCase().includes(q) ||
            r.title.toLowerCase().includes(q) ||
            r.currentDepartment.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
        if (sortBy === 'amount') return (b.amount || 0) - (a.amount || 0);
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [myRequests, search, statusFilter, categoryFilter, sortBy]);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-[#174D3B] text-[#F7F6F0] rounded-2xl p-6 shadow-elevated flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A8C8B5]">
            Employee Workspace • {currentUser?.department} Department
          </span>
          <h2 className="text-2xl font-bold font-display mt-1">
            Hello, {currentUser?.name}
          </h2>
          <p className="text-xs sm:text-sm text-[#E9F4ED]/85 mt-1 max-w-xl">
            Submit requests in plain language or structured forms and track every approval stage in real time—no silent waiting.
          </p>
        </div>
        <button
          onClick={() => navigate('/create-request')}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#22966B] hover:bg-[#2EB07F] text-white text-sm font-semibold shadow-sm transition-all shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          Create New Request
        </button>
      </div>

      {stats.clarification > 0 && (
        <div className="p-4 rounded-2xl bg-[#F5D98B]/40 border border-[#E89A55]/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-[#7A5413]">
            <AlertCircle className="w-5 h-5 shrink-0 text-[#9A4815]" />
            <span>
              You have <strong>{stats.clarification}</strong> request(s) awaiting your clarification response before workflow execution can resume.
            </span>
          </div>
          <button
            onClick={() => setStatusFilter('Clarification Requested')}
            className="px-3 py-1.5 rounded-lg bg-[#9A4815] text-white text-xs font-semibold shrink-0"
          >
            View Now
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Submitted" value={stats.total} subtitle="All requests created by you" icon={FileText} accent="forest" />
        <StatCard title="In Progress / Pending" value={stats.pending} subtitle="Active across departments" icon={Clock} accent="yellow" />
        <StatCard title="Completed" value={stats.approvedOrCompleted} subtitle="Fulfilled & closed" icon={CheckCircle2} accent="emerald" />
        <StatCard title="Rejected" value={stats.rejected} subtitle="Policy or budget declined" icon={XCircle} accent="red" />
      </div>

      {/* My Requests Table */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl shadow-card overflow-hidden">
        <div className="p-5 border-b border-[#E9E5D9] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#252B27]">My Requests</h3>
            <p className="text-xs text-[#777E78]">Click any row to inspect the full workflow timeline and approval comments</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#777E78] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID or title..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none"
            >
              <option value="All">All Categories</option>
              {REQUEST_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Pending Approval">Pending Approval</option>
              <option value="Waiting for Department">Waiting for Department</option>
              <option value="In Progress">In Progress</option>
              <option value="Delayed">Delayed</option>
              <option value="Escalated">Escalated</option>
              <option value="Clarification Requested">Clarification Requested</option>
              <option value="Completed">Completed</option>
              <option value="Rejected">Rejected</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amount">Highest Amount</option>
            </select>
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No requests match your filters"
              description="Try clearing your filters or create a new request using Natural Language AI."
              action={
                <button
                  onClick={() => navigate('/create-request')}
                  className="px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
                >
                  Create Request
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F6F0] border-b border-[#E9E5D9] text-[11px] font-bold uppercase tracking-wider text-[#777E78]">
                  <th className="py-3 px-4">Request ID</th>
                  <th className="py-3 px-4">Request Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4">Current Dept</th>
                  <th className="py-3 px-4">Current Assignee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EFE7] text-xs">
                {filteredRequests.map((req) => (
                  <tr
                    key={req.id}
                    onClick={() => navigate(`/requests/${req.id}`)}
                    className="hover:bg-[#E9F4ED]/35 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono font-bold text-[#174D3B] whitespace-nowrap">{req.id}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#252B27]">{req.title}</p>
                      {req.amount > 0 && (
                        <span className="text-[11px] text-[#777E78]">{formatCurrency(req.amount)}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#252B27] whitespace-nowrap">{req.category}</td>
                    <td className="py-3.5 px-4 text-[#777E78] whitespace-nowrap">{formatDate(req.createdAt)}</td>
                    <td className="py-3.5 px-4 font-medium text-[#174D3B] whitespace-nowrap">{req.currentDepartment}</td>
                    <td className="py-3.5 px-4 text-[#252B27] whitespace-nowrap">{req.currentAssigneeName}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap"><StatusBadge status={req.status} size="xs" /></td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/requests/${req.id}`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0EFE7] hover:bg-[#174D3B] hover:text-white text-[#252B27] font-semibold transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
