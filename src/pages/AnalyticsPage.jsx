import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { BarChart3, AlertTriangle, Clock, TrendingUp, ArrowUpRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import StatCard from '../components/common/StatCard';
import { detectBottlenecks } from '../services/workflowEngine';
import { formatCurrency } from '../utilities/formatters';

const PIE_COLORS = ['#174D3B', '#22966B', '#A8C8B5', '#E89A55', '#F5D98B', '#E58B83'];

export default function AnalyticsPage() {
  const { requests, tasks, departments, escalateRequest, analyticsData, runSlaWatchdogNow } = useApp();
  const navigate = useNavigate();

  const bottlenecks = useMemo(() => {
    if (analyticsData?.bottlenecks?.length) return analyticsData.bottlenecks;
    return detectBottlenecks(requests, tasks, departments);
  }, [analyticsData, requests, tasks, departments]);

  const delayedBottlenecks = bottlenecks.filter((b) => b.delayedCount > 0);

  const deptAnalytics = useMemo(() => {
    return departments.map((d) => {
      const dTasks = tasks.filter((t) => t.department === d.name);
      const completed = dTasks.filter((t) => t.status === 'Completed');
      const pending = dTasks.filter((t) => ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status));
      const avgHrs = completed.length
        ? Math.round(
            completed.reduce((acc, t) => {
              return acc + Math.max(1, (new Date(t.completedAt) - new Date(t.createdAt)) / (1000 * 60 * 60));
            }, 0) / completed.length
          )
        : d.slaHours;
      return {
        department: d.name,
        totalTasks: dTasks.length,
        completed: completed.length,
        pending: pending.length,
        avgApprovalHours: avgHrs,
        slaTarget: d.slaHours,
      };
    });
  }, [departments, tasks]);

  const completionTrends = useMemo(() => {
    const days = {};
    requests.forEach((r) => {
      const day = String(r.createdAt || '').slice(5, 10) || 'Today';
      if (!days[day]) days[day] = { day, submitted: 0, completed: 0, active: 0 };
      days[day].submitted += 1;
      if (r.status === 'Completed') days[day].completed += 1;
      else if (r.status !== 'Rejected') days[day].active += 1;
    });
    return Object.values(days).sort((a, b) => a.day.localeCompare(b.day));
  }, [requests]);

  const pendingDist = useMemo(() => {
    const counts = {};
    requests
      .filter((r) => !['Completed', 'Rejected'].includes(r.status))
      .forEach((r) => {
        counts[r.currentDepartment] = (counts[r.currentDepartment] || 0) + 1;
      });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [requests]);

  const totalSpendInFlight = useMemo(
    () => requests.filter((r) => r.status !== 'Rejected').reduce((s, r) => s + Number(r.amount || 0), 0),
    [requests]
  );

  const avgCycleTime = useMemo(() => {
    const closed = requests.filter((r) => r.completedAt && r.createdAt);
    if (!closed.length) return 18;
    return Math.round(
      closed.reduce((acc, r) => acc + (new Date(r.completedAt) - new Date(r.createdAt)) / (1000 * 60 * 60), 0) /
        closed.length
    );
  }, [requests]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
          Operational Intelligence & SLA Telemetry
        </span>
        <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#174D3B]" />
          Analytics & Bottleneck Detection
        </h2>
        <p className="text-xs text-[#777E78] mt-0.5">
          All metrics are computed live from Meridian Components workflow tasks, timestamps, and configured SLA deadlines.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Avg Cycle Time" value={`${avgCycleTime}h`} subtitle="End-to-end fulfillment" icon={Clock} accent="forest" />
        <StatCard title="Bottleneck Depts" value={delayedBottlenecks.length} subtitle="Departments with SLA breaches" icon={AlertTriangle} accent="red" />
        <StatCard title="Active Spend Governed" value={formatCurrency(totalSpendInFlight)} subtitle="Policy-validated value" icon={TrendingUp} accent="emerald" />
        <StatCard
          title="Completion Rate"
          value={`${Math.round((requests.filter((r) => r.status === 'Completed').length / Math.max(1, requests.length)) * 100)}%`}
          subtitle="Requests closed cleanly"
          icon={BarChart3}
          accent="sage"
        />
      </div>

      {/* Bottleneck Detection Panel */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#252B27] flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#E89A55]" />
              Live Bottleneck & SLA Delay Detection
            </h3>
            <p className="text-xs text-[#777E78]">
              Automatic 15-min watchdog triggers 4h/12h reminders, 24h backup reassignment, and 48h Senior Management escalation.
            </p>
          </div>
          {runSlaWatchdogNow && (
            <button
              onClick={runSlaWatchdogNow}
              className="px-3.5 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold shrink-0"
            >
              Run SLA Watchdog Now
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {delayedBottlenecks.map((b) => (
            <div key={b.department} className="p-4 rounded-2xl bg-[#F7F6F0] border border-[#E89A55]/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-[#9A4815]">Bottleneck Department</span>
                  <h4 className="text-base font-bold text-[#252B27]">{b.department} Department</h4>
                </div>
                <div className="text-right">
                  <span className="px-2.5 py-1 rounded-full bg-[#E89A55]/25 text-[#9A4815] text-xs font-bold">
                    {b.delayedCount} Delayed • Avg {b.avgDelayHours}h
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                {b.delayedRequests.map((dr) => (
                  <div key={dr.requestId} className="p-2.5 rounded-xl bg-white border border-[#E9E5D9] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <button
                        onClick={() => navigate(`/requests/${dr.requestId}`)}
                        className="font-mono font-bold text-[#174D3B] hover:underline inline-flex items-center gap-1"
                      >
                        {dr.requestId}
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <p className="text-[#252B27] truncate">{dr.taskTitle} ({dr.assignedUserName})</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-[#9A4815]">+{dr.delayHours}h</span>
                      {dr.status !== 'Escalated' && (
                        <button
                          onClick={() => escalateRequest(dr.requestId, `${b.department} approval delayed by ${dr.delayHours} hours.`)}
                          className="px-2 py-1 rounded-lg bg-[#E89A55] text-white text-[10px] font-bold hover:opacity-90"
                        >
                          Escalate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-[#E9F4ED] border border-[#A8C8B5]/60 text-xs text-[#174D3B]">
                <strong>Suggested Improvement:</strong> {b.suggestion}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">Department Workload Comparison</h3>
          <p className="text-xs text-[#777E78] mb-4">Completed vs Pending tasks across departments</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptAnalytics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#777E78' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777E78' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="completed" name="Completed" fill="#22966B" radius={[6, 6, 0, 0]} />
                <Bar dataKey="pending" name="Pending/Active" fill="#174D3B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">Approval Time by Department vs SLA Target (Hours)</h3>
          <p className="text-xs text-[#777E78] mb-4">Average turnaround time compared to configured SLA</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptAnalytics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#777E78' }} />
                <YAxis tick={{ fontSize: 11, fill: '#777E78' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="avgApprovalHours" name="Avg Hours" fill="#E89A55" radius={[6, 6, 0, 0]} />
                <Bar dataKey="slaTarget" name="SLA Target (h)" fill="#A8C8B5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">Request Submission & Completion Trends</h3>
          <p className="text-xs text-[#777E78] mb-4">Daily workflow throughput</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={completionTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#777E78' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777E78' }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="submitted" name="Submitted" stroke="#174D3B" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="completed" name="Completed" stroke="#22966B" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27]">Pending Request Distribution</h3>
          <p className="text-xs text-[#777E78] mb-4">Where active requests are currently waiting</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pendingDist} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={3}>
                  {pendingDist.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Historical Bottleneck Telemetry (300 Past Cases Dataset) */}
      {analyticsData?.historicalBottlenecks?.byDepartment?.length > 0 && (
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
                Historical Process Mining ({analyticsData.historicalBottlenecks.totalCases} Cases · {analyticsData.historicalBottlenecks.totalSteps} Steps)
              </span>
              <h3 className="text-base font-bold text-[#252B27] font-display mt-0.5">
                Where Intent Waits: Avg Queue Wait Time vs Actual Work Time (Hours)
              </h3>
              <p className="text-xs text-[#777E78] mt-0.5">
                Derived from Meridian Components Q3–Q4 historical case logs (`past_cases.csv`) across 300 completed workflows.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analyticsData.historicalBottlenecks.byDepartment}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9E5D9" />
                  <XAxis dataKey="department_name" tick={{ fontSize: 11, fill: '#777E78' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#777E78' }} />
                  <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E9E5D9', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="avg_wait_hours" name="Avg Queue Wait (hrs)" fill="#E89A55" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="avg_work_hours" name="Avg Work Duration (hrs)" fill="#174D3B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-5 space-y-2">
              {analyticsData.historicalBottlenecks.byDepartment.slice(0, 6).map((row) => (
                <div key={row.department_name} className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#252B27]">{row.department_name}</span>
                    <p className="text-[11px] text-[#777E78]">
                      {row.step_count} steps · {row.case_count} cases
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-[#9A4815]">{Number(row.avg_wait_hours || 0).toFixed(1)}h wait</span>
                    <p className="text-[11px] text-[#174D3B] font-medium">
                      {Number(row.avg_work_hours || 0).toFixed(1)}h work · max {Number(row.max_wait_hours || 0).toFixed(0)}h
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
