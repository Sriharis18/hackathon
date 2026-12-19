import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  User,
  Building2,
  FileText,
  AlertTriangle,
  Sparkles,
  ShieldCheck,
  History,
  CheckCircle2,
  ArrowUpCircle,
  Send,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { StatusBadge, PriorityBadge } from '../components/common/StatusBadge';
import WorkflowTimeline from '../components/common/WorkflowTimeline';
import EmptyState from '../components/common/EmptyState';
import api from '../services/api';
import { computeRequestProgress } from '../services/workflowEngine';
import { formatCurrency, formatDateTime, formatDurationBetween } from '../utilities/formatters';
import { ADMIN_ROLES, ROLES } from '../data/constants';

export default function RequestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    requests,
    tasks,
    auditLogs,
    currentUser,
    submitClarificationResponse,
    escalateRequest,
  } = useApp();

  const [tab, setTab] = useState('timeline');
  const [clarifyReply, setClarifyReply] = useState('');
  const [liveTracking, setLiveTracking] = useState(null);

  useEffect(() => {
    let active = true;
    api.get(`/tracking/${id}`)
      .then((res) => {
        if (active && res.data?.data) setLiveTracking(res.data.data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [id, requests, tasks]);

  const request = requests.find((r) => r.id === id) || (liveTracking?.request ? {
    id: liveTracking.request.request_number,
    dbId: liveTracking.request.id,
    title: liveTracking.request.request_title,
    category: liveTracking.request.request_category,
    description: liveTracking.request.request_description,
    amount: Number(liveTracking.request.requested_amount || 0),
    quantity: Number(liveTracking.request.quantity || 1),
    requiredDate: liveTracking.request.required_date ? String(liveTracking.request.required_date).slice(0, 10) : '',
    businessJustification: liveTracking.request.business_justification,
    vendor: liveTracking.request.vendor_name || '',
    requesterId: liveTracking.request.requester_id,
    requesterName: liveTracking.request.requester_name,
    requesterDepartment: liveTracking.request.requester_department,
    priority: liveTracking.request.priority,
    status: liveTracking.request.current_status,
    currentDepartment: liveTracking.request.current_department_name || 'Pending',
    currentAssigneeName: liveTracking.request.current_assigned_user_name || 'Unassigned',
    createdAt: liveTracking.request.submitted_at,
    updatedAt: liveTracking.request.updated_at,
    completedAt: liveTracking.request.completed_at,
    delayReason: liveTracking.request.delay_reason,
    rejectionReason: liveTracking.request.rejection_reason,
    aiAnalysis: typeof liveTracking.request.ai_analysis_json === 'string'
      ? JSON.parse(liveTracking.request.ai_analysis_json)
      : liveTracking.request.ai_analysis_json,
  } : null);

  const requestTasks = useMemo(
    () => tasks.filter((t) => t.requestId === id).sort((a, b) => a.stepOrder - b.stepOrder),
    [tasks, id]
  );

  const requestLogs = useMemo(() => {
    const fromCtx = auditLogs.filter((l) => l.requestId === id);
    if (fromCtx.length > 0) return fromCtx;
    return (liveTracking?.executionHistory || []).map((l) => ({
      id: `AUD-${l.id}`,
      event: l.action_type,
      requestId: l.request_number || id,
      userName: l.actor_name || 'FlowPilot Engine',
      department: l.actor_department || 'Platform',
      timestamp: l.created_at,
      description: l.action_description,
    }));
  }, [auditLogs, id, liveTracking]);

  if (!request) {
    return (
      <EmptyState
        title="Workflow Request Not Found"
        description={`No request with ID "${id}" exists in the Nexora Technologies workflow registry.`}
        action={
          <button
            onClick={() => navigate('/overview')}
            className="px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
          >
            Back to Overview
          </button>
        }
      />
    );
  }

  const progress = request.status === 'Completed' ? 100 : computeRequestProgress(requestTasks);
  const activeTasksList = requestTasks.filter((t) =>
    ['Pending Approval', 'In Progress', 'Delayed', 'Escalated', 'Clarification Requested'].includes(t.status)
  );
  const activeTask = activeTasksList[0] || null;
  const waitingDuration = formatDurationBetween(request.updatedAt || request.createdAt);

  const parallelStageLabel = activeTasksList.length > 1
    ? activeTasksList.map((t) => `${t.department}${t.assignmentMode === 'department_queue' && !t.claimedBy ? ' (Queue)' : ''}`).join(' & ')
    : `${request.currentDepartment} (${activeTask?.assignmentMode === 'department_queue' && !activeTask?.claimedBy ? 'Department Queue — Open to Claim' : request.currentAssigneeName})`;

  const statusNarrative =
    request.status === 'Completed'
      ? `Completed on ${formatDateTime(request.completedAt)}. All required approvals and departmental actions have been fulfilled.`
      : request.status === 'Rejected'
      ? `Workflow terminated: ${request.rejectionReason || 'Rejected during review.'}`
      : request.status === 'Clarification Requested'
      ? `Paused for clarification from ${request.requesterName}.`
      : activeTasksList.length > 1
      ? `Your request is running in parallel across ${parallelStageLabel}.`
      : `Your request is currently waiting for ${parallelStageLabel}.`;

  const canEscalate =
    !['Completed', 'Rejected', 'Escalated'].includes(request.status) &&
    (ADMIN_ROLES.includes(currentUser?.role) || currentUser?.role === ROLES.MANAGER || request.status === 'Delayed');

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Back */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174D3B] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {canEscalate && (
          <button
            onClick={() => escalateRequest(request.id, 'Manual SLA escalation triggered from tracking view.')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E89A55]/20 hover:bg-[#E89A55]/35 text-[#9A4815] text-xs font-semibold border border-[#E89A55]/50 transition-colors"
          >
            <ArrowUpCircle className="w-4 h-4" />
            Escalate to Senior Management
          </button>
        )}
      </div>

      {/* Hero Live Tracking Summary Card */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-extrabold text-[#174D3B] bg-[#E9F4ED] px-2.5 py-1 rounded-lg">
                {request.id}
              </span>
              <span className="text-xs font-semibold text-[#777E78]">{request.category}</span>
              <PriorityBadge priority={request.priority} />
              <StatusBadge status={request.status} />
            </div>
            <h2 className="text-xl font-bold text-[#252B27] font-display">{request.title}</h2>
            <p className="text-xs text-[#777E78] max-w-3xl">{request.description}</p>
          </div>

          <div className="text-left lg:text-right shrink-0">
            {request.amount > 0 && (
              <p className="text-2xl font-extrabold text-[#174D3B] font-display">
                {formatCurrency(request.amount)}
              </p>
            )}
            <p className="text-xs text-[#777E78]">Qty: {request.quantity} • Required by {request.requiredDate || 'Flexible'}</p>
          </div>
        </div>

        {/* Live Narrative Banner */}
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 text-xs ${
            request.status === 'Rejected'
              ? 'bg-[#E58B83]/15 border-[#E58B83]/50 text-[#8E2A23]'
              : request.status === 'Delayed' || request.status === 'Escalated'
              ? 'bg-[#E89A55]/15 border-[#E89A55]/50 text-[#9A4815]'
              : request.status === 'Completed'
              ? 'bg-[#E9F4ED] border-[#A8C8B5] text-[#174D3B]'
              : 'bg-[#F2F9F5] border-[#A8C8B5]/60 text-[#174D3B]'
          }`}
        >
          {request.status === 'Delayed' || request.status === 'Escalated' ? (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-bold text-sm">{statusNarrative}</p>
            {request.delayReason && (
              <p className="text-xs opacity-90">
                <strong>Delay / Escalation Reason:</strong> {request.delayReason}
              </p>
            )}
          </div>
        </div>

        {/* Clarification Response Box if Requester */}
        {request.status === 'Clarification Requested' && currentUser?.id === request.requesterId && (
          <div className="p-4 rounded-xl bg-[#F5D98B]/30 border border-[#E89A55]/50 space-y-2.5">
            <p className="text-xs font-bold text-[#7A5413]">
              Clarification Requested — Reply to Resume Workflow
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={clarifyReply}
                onChange={(e) => setClarifyReply(e.target.value)}
                placeholder="Provide requested details or vendor quote reference..."
                className="flex-1 text-xs px-3.5 py-2 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
              />
              <button
                onClick={() => {
                  submitClarificationResponse(request.id, clarifyReply);
                  setClarifyReply('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                Submit Reply
              </button>
            </div>
          </div>
        )}

        {/* Progress Bar */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-[#252B27]">Overall Workflow Completion</span>
            <span className="font-bold text-[#174D3B]">{progress}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#F0EFE7] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                request.status === 'Rejected' ? 'bg-[#E58B83]' : 'bg-[#22966B]'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#F0EFE7] text-xs">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#22966B]" />
            <div>
              <span className="text-[10px] uppercase text-[#777E78] block">Submitted By</span>
              <span className="font-semibold text-[#252B27]">{request.requesterName}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#22966B]" />
            <div>
              <span className="text-[10px] uppercase text-[#777E78] block">Current Department</span>
              <span className="font-semibold text-[#174D3B]">{request.currentDepartment}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#22966B]" />
            <div>
              <span className="text-[10px] uppercase text-[#777E78] block">Stage Waiting Duration</span>
              <span className="font-semibold text-[#252B27]">
                {request.completedAt ? 'Closed' : waitingDuration}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#22966B]" />
            <div>
              <span className="text-[10px] uppercase text-[#777E78] block">Attachment / Vendor</span>
              <span className="font-semibold text-[#252B27] truncate block max-w-[170px]">
                {request.vendor || request.supportingDoc || 'None'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-[#E9E5D9] pb-1">
        {[
          { key: 'timeline', label: `Workflow Timeline (${requestTasks.length} steps)`, icon: Clock },
          { key: 'ai', label: 'AI & Policy Analysis', icon: Sparkles },
          { key: 'audit', label: `Audit History (${requestLogs.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold transition-colors ${
                tab === t.key
                  ? 'bg-white text-[#174D3B] border border-b-0 border-[#E9E5D9]'
                  : 'text-[#777E78] hover:text-[#252B27]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {tab === 'timeline' && (
        <WorkflowTimeline request={request} tasks={requestTasks} />
      )}

      {tab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card space-y-4">
            <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#22966B]" />
              AI Request Analysis
            </h3>
            {request.rawPrompt && (
              <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-xs">
                <span className="text-[10px] font-bold uppercase text-[#777E78] block mb-1">
                  Original Employee Prompt
                </span>
                <p className="italic text-[#252B27]">"{request.rawPrompt}"</p>
              </div>
            )}
            <div className="space-y-2 text-xs">
              <p><strong>Extracted Intent:</strong> {request.aiAnalysis?.intent || request.category}</p>
              <p><strong>Target Departments:</strong> {request.aiAnalysis?.extractedDepartment || request.currentDepartment}</p>
              <p><strong>Risk Level:</strong> <span className="text-[#9A4815] font-semibold">{request.aiAnalysis?.riskLevel || 'Standard'}</span></p>
              <p><strong>Business Justification:</strong> {request.businessJustification}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(request.aiAnalysis?.entities || []).map((ent) => (
                <span key={ent} className="px-2.5 py-1 rounded-lg bg-[#E9F4ED] text-[#174D3B] text-[11px] font-semibold">
                  {ent}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card space-y-3">
            <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#22966B]" />
              Policy Validation Decisions
            </h3>
            {(request.aiAnalysis?.policyDecisions || []).map((pd, i) => (
              <div key={i} className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#252B27]">{pd.label || pd.policyName} ({pd.policyId})</span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#E9E5D9] text-[10px] font-bold text-[#174D3B]">
                    {pd.status || pd.result}
                  </span>
                </div>
                <p className="text-[11px] text-[#777E78] mt-1">{pd.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#252B27] mb-4">Immutable Request Execution History</h3>
          {requestLogs.length === 0 ? (
            <p className="text-xs text-[#777E78]">No audit events recorded for this request yet.</p>
          ) : (
            <div className="space-y-3">
              {requestLogs.map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-[#174D3B]">{log.event}</span>
                    <p className="text-[#252B27] mt-0.5">{log.description}</p>
                  </div>
                  <div className="text-right text-[11px] text-[#777E78]">
                    <p className="font-semibold text-[#252B27]">{log.userName} ({log.department})</p>
                    <p>{formatDateTime(log.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
