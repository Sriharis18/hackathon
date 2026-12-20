import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Layers,
  GitBranch,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Timer,
  UserPlus,
  ShieldPlus,
  CheckSquare,
  ArrowUpRight,
  Activity,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { ROLES } from '../../data/constants';
import StatCard from '../../components/common/StatCard';
import { StatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { detectBottlenecks } from '../../services/workflowEngine';
import { formatCurrency, formatDateTime } from '../../utilities/formatters';

const CHART_COLORS = ['#174D3B', '#22966B', '#A8C8B5', '#E89A55', '#F5D98B', '#E58B83'];

export default function AdminDashboard() {
  const { requests, tasks, departments, auditLogs, currentUser, analyticsData } = useApp();
  const navigate = useNavigate();
  const [activityTab, setActivityTab] = useState('processing');

  const stats = useMemo(() => {
    const total = requests.length;
    const completed = requests.filter((r) => r.status === 'Completed').length;
    const rejected = requests.filter((r) => r.status === 'Rejected').length;
    const delayed = requests.filter((r) => r.status === 'Delayed' || r.status === 'Escalated').length;
    const active = total - completed - rejected;
    const pendingApprovals = tasks.filter(
      (t) => t.taskType === 'approval' && ['Pending Approval', 'Delayed', 'Escalated'].includes(t.status)
    ).length;

    const completedWithDates = requests.filter((r) => r.completedAt && r.createdAt);
    const avgHours = completedWithDates.length
      ? Math.round(
          completedWithDates.reduce((acc, r) => {
            return acc + (new Date(r.completedAt) - new Date(r.createdAt)) / (1000 * 60 * 60);
          }, 0) / completedWithDates.length
        )
      : 18;

    return { total, active, pendingApprovals, completed, delayed, avgHours };
  }, [requests, tasks]);

  // Requests Over Time (derived + realistic daily trend)
  const trendData = useMemo(() => {
    const map = {};
    requests.forEach((r) => {
      const day = String(r.createdAt || '').slice(5, 10) || 'Today';
      if (!map[day]) map[day] = { date: day, submitted: 0, completed: 0, pending: 0 };
      map[day].submitted += 1;
      if (r.status === 'Completed') map[day].completed += 1;
      else if (r.status !== 'Rejected') map[day].pending += 1;
    });
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  }, [requests]);

  // Category Distribution
  const categoryData = useMemo(() => {
    const counts = {};
    requests.forEach((r) => {
      counts[r.category] = (counts[r.category] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [requests]);

  // Department Performance Workload
  const departmentWorkload = useMemo(() => {
    return departments
      .filter((d) => ['HR', 'IT', 'Finance', 'Procurement', 'Operations'].includes(d.name))
      .map((dept) => {
        const deptTasks = tasks.filter((t) => t.department === dept.name);
        const activeCount = deptTasks.filter((t) =>
          ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status)
        ).length;
        const completedCount = deptTasks.filter((t) => t.status === 'Completed').length;
        const delayedCount = deptTasks.filter((t) => t.status === 'Delayed' || t.status === 'Escalated').length;
        return {
          name: dept.name,
          active: activeCount,
          completed: completedCount,
          delayed: delayedCount,
          total: deptTasks.length,
        };
      });
  }, [departments, tasks]);

  const bottlenecks = useMemo(() => {
    if (analyticsData?.bottlenecks?.length) {
      return analyticsData.bottlenecks;
    }
    return detectBottlenecks(requests, tasks, departments).filter((b) => b.delayedCount > 0);
  }, [analyticsData, requests, tasks, departments]);

  const filteredActivityRequests = useMemo(() => {
    if (activityTab === 'submitted') {
      return [...requests].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
    }
    if (activityTab === 'completed') {
      return requests.filter((r) => r.status === 'Completed').slice(0, 5);
    }
    return requests
      .filter((r) => !['Completed', 'Rejected'].includes(r.status))
      .slice(0, 5);
  }, [requests, activityTab]);

  return (
    <div className="space-y-6">
      {/* Header Banner + Quick Actions */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
            Nexora Technologies • Command Center
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5">
            Welcome back, {currentUser?.name}
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Live enterprise visibility across {requests.length} workflows, {departments.length} departments, and active policy gates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate('/employees')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0EFE7] hover:bg-[#E9E5D9] text-[#252B27] text-xs font-semibold transition-colors"
          >
            <UserPlus className="w-4 h-4 text-[#174D3B]" />
            Add Employee
          </button>
          <button
            onClick={() => navigate('/policies')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0EFE7] hover:bg-[#E9E5D9] text-[#252B27] text-xs font-semibold transition-colors"
          >
            <ShieldPlus className="w-4 h-4 text-[#174D3B]" />
            Create Policy
          </button>
          <button
            onClick={() => navigate('/approvals')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E9F4ED] hover:bg-[#A8C8B5]/40 text-[#174D3B] text-xs font-semibold transition-colors"
          >
            <CheckSquare className="w-4 h-4" />
            View Approvals ({stats.pendingApprovals})
          </button>
          <button
            onClick={() => navigate('/workflows')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold transition-colors"
          >
            {currentUser?.role === ROLES.SUPER_ADMIN ? 'Overall Request Track' : 'All Workflows'}
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard title="Total Requests" value={stats.total} subtitle="All company workflows" icon={Layers} accent="forest" />
        <StatCard title="Active Workflows" value={stats.active} subtitle="In flight right now" icon={GitBranch} accent="emerald" />
        <StatCard title="Pending Approvals" value={stats.pendingApprovals} subtitle="Awaiting human action" icon={Clock} accent="yellow" onClick={() => navigate('/approvals')} />
        <StatCard title="Completed" value={stats.completed} subtitle="Fulfilled end-to-end" icon={CheckCircle2} accent="emerald" />
        <StatCard title="Delayed / Escalated" value={stats.delayed} subtitle="Past configured SLA" icon={AlertTriangle} accent="red" onClick={() => navigate('/analytics')} />
        <StatCard title="Avg Processing" value={`${stats.avgHours}h`} subtitle="Submission to close" icon={Timer} accent="sage" />
      </div>

      {/* A. Request Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#252B27]">Requests Over Time & Completion Velocity</h3>
              <p className="text-xs text-[#777E78]">Submitted vs Completed vs Pending workflows by date</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="forestGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#174D3B" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#174D3B" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="emeraldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22966B" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#22966B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#777E78' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777E78' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                <Area type="monotone" dataKey="submitted" name="Submitted" stroke="#174D3B" fill="url(#forestGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="completed" name="Completed" stroke="#22966B" fill="url(#emeraldGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="pending" name="Pending/Active" stroke="#E89A55" fill="none" strokeWidth={2} strokeDasharray="4 4" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">Request Category Distribution</h3>
          <p className="text-xs text-[#777E78] mb-3">Breakdown across enterprise intent categories</p>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={3}>
                  {categoryData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2">
            {categoryData.slice(0, 4).map((cat, idx) => (
              <div key={cat.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate text-[#252B27]">{cat.name}</span>
                </div>
                <span className="font-semibold text-[#174D3B]">{cat.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* B. Department Performance & D. Bottleneck Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">Department Performance & Workload</h3>
          <p className="text-xs text-[#777E78] mb-4">Active vs Completed vs Delayed tasks per department</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentWorkload}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#777E78' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777E78' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                <Bar dataKey="completed" name="Completed" fill="#22966B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="active" name="Active Queue" fill="#174D3B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="delayed" name="Delayed" fill="#E89A55" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Bottleneck Alerts */}
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E89A55]" />
                SLA Bottleneck Alerts
              </h3>
              <p className="text-xs text-[#777E78]">Departments with tasks stalled beyond configured SLA</p>
            </div>
            <button
              onClick={() => navigate('/analytics')}
              className="text-xs font-semibold text-[#22966B] hover:underline"
            >
              Full Analysis →
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {bottlenecks.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-[#E9F4ED] text-[#174D3B] text-xs font-medium">
                All departments are operating within SLA thresholds.
              </div>
            ) : (
              bottlenecks.map((b) => (
                <div key={b.department} className="p-3.5 rounded-xl bg-[#F7F6F0] border border-[#E89A55]/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#252B27]">
                      {b.department} Department • {b.delayedCount} Delayed Task(s)
                    </span>
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#E89A55]/20 text-[#9A4815]">
                      Avg Delay: {b.avgDelayHours}h
                    </span>
                  </div>
                  <p className="text-[11px] text-[#777E78] mt-1.5">
                    <strong className="text-[#174D3B]">Suggested Action:</strong> {b.suggestion}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* C. Live Workflow Activity & E. Recent Execution Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="text-sm font-bold text-[#252B27]">Live Workflow Activity</h3>
            <div className="flex items-center gap-1 bg-[#F0EFE7] p-1 rounded-xl">
              {[
                { key: 'processing', label: 'Processing' },
                { key: 'submitted', label: 'Recently Submitted' },
                { key: 'completed', label: 'Completed' },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setActivityTab(t.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    activityTab === t.key ? 'bg-white text-[#174D3B] shadow-sm' : 'text-[#777E78] hover:text-[#252B27]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredActivityRequests.map((req) => (
              <div
                key={req.id}
                onClick={() => navigate(`/requests/${req.id}`)}
                className="p-3.5 rounded-xl border border-[#E9E5D9] hover:border-[#A8C8B5] bg-[#F7F6F0]/60 hover:bg-[#E9F4ED]/35 cursor-pointer transition-all flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#174D3B]">{req.id}</span>
                    <PriorityBadge priority={req.priority} />
                    <span className="text-[11px] text-[#777E78]">{req.category}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#252B27] truncate mt-1">{req.title}</p>
                  <p className="text-xs text-[#777E78]">
                    {req.requesterName} • Stage: <strong className="text-[#252B27]">{req.currentDepartment}</strong> ({req.currentAssigneeName})
                  </p>
                </div>
                <div className="text-right space-y-1">
                  <StatusBadge status={req.status} />
                  {req.amount > 0 && (
                    <p className="text-xs font-bold text-[#252B27]">{formatCurrency(req.amount)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Execution Activity */}
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#22966B]" />
              Recent Execution Log
            </h3>
            <button
              onClick={() => navigate('/audit-logs')}
              className="text-xs font-semibold text-[#22966B] hover:underline"
            >
              Audit Trail →
            </button>
          </div>
          <div className="space-y-3">
            {auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="pb-3 border-b border-[#F0EFE7] last:border-none last:pb-0">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#174D3B]">{log.event}</span>
                  <span className="font-mono text-[#777E78]">{log.requestId}</span>
                </div>
                <p className="text-xs text-[#252B27] mt-0.5 line-clamp-2">{log.description}</p>
                <p className="text-[10px] text-[#777E78] mt-1">
                  {log.userName} • {formatDateTime(log.timestamp)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
