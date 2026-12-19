import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckSquare,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ArrowUpRight,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { StatusBadge, PriorityBadge } from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import Modal from '../components/common/Modal';
import { formatCurrency, formatDateTime } from '../utilities/formatters';

export default function ApprovalsPage() {
  const {
    requests,
    tasks,
    canUserActOnTask,
    approveOrCompleteTask,
    rejectTask,
    requestClarification,
    currentUser,
  } = useApp();
  const navigate = useNavigate();

  const [commentByTask, setCommentByTask] = useState({});
  const [rejectModalTask, setRejectModalTask] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [clarifyModalTask, setClarifyModalTask] = useState(null);
  const [clarifyText, setClarifyText] = useState('');

  const actionableApprovals = useMemo(() => {
    return tasks
      .filter((t) => t.taskType === 'approval')
      .map((task) => {
        const request = requests.find((r) => r.id === task.requestId);
        return { task, request };
      })
      .filter(({ task, request }) => request && canUserActOnTask(task, request));
  }, [tasks, requests, canUserActOnTask]);

  return (
    <div className="space-y-6">
      {/* Human-in-the-loop Banner */}
      <div className="bg-[#E9F4ED] border border-[#A8C8B5] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#174D3B] text-white flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#174D3B] font-display">
              Human-in-the-Loop Approval Centre ({actionableApprovals.length} Pending)
            </h2>
            <p className="text-xs text-[#174D3B]/85 mt-0.5">
              Financial commitments and consequential authorisations always require explicit human action—FlowPilot AI never auto-approves spending or policy exceptions.
            </p>
          </div>
        </div>
        <div className="text-xs font-semibold text-[#174D3B] bg-white/80 px-3 py-2 rounded-xl border border-[#A8C8B5] shrink-0">
          Approver: {currentUser?.name}
        </div>
      </div>

      {actionableApprovals.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No pending approvals in your queue"
          description="All requests requiring your authorisation have been processed. Check Department Tasks or All Workflows for broader operational visibility."
          action={
            <button
              onClick={() => navigate('/overview')}
              className="px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
            >
              Return to Dashboard
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {actionableApprovals.map(({ task, request }) => {
            const previousApprovals = tasks
              .filter((t) => t.requestId === request.id && t.stepOrder < task.stepOrder && t.status === 'Completed')
              .sort((a, b) => a.stepOrder - b.stepOrder);

            return (
              <div
                key={task.id}
                className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => navigate(`/requests/${request.id}`)}
                          className="font-mono text-xs font-extrabold text-[#174D3B] bg-[#E9F4ED] px-2.5 py-1 rounded-lg hover:underline inline-flex items-center gap-1"
                        >
                          {request.id}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <PriorityBadge priority={request.priority} />
                        <StatusBadge status={task.status} size="xs" />
                      </div>
                      <h3 className="text-base font-bold text-[#252B27] mt-2">{request.title}</h3>
                      <p className="text-xs text-[#777E78] mt-0.5">
                        Employee: <strong className="text-[#252B27]">{request.requesterName}</strong> ({request.requesterDepartment}) • {request.category}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-extrabold text-[#174D3B] font-display">
                        {request.amount > 0 ? formatCurrency(request.amount) : 'Non-Monetary'}
                      </p>
                      <p className="text-[11px] text-[#777E78]">Due: {formatDateTime(task.dueAt)}</p>
                    </div>
                  </div>

                  {/* Current Stage & Justification */}
                  <div className="p-3.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#174D3B]">
                        Current Stage (Step {task.stepOrder}): {task.title}
                      </span>
                      <span className="text-[11px] font-semibold text-[#777E78]">{task.department}</span>
                    </div>
                    <p className="text-[#252B27]">
                      <strong>Business Justification:</strong> {request.businessJustification}
                    </p>
                  </div>

                  {/* Policy Requirements */}
                  {request.aiAnalysis?.policyDecisions?.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#777E78] mb-1.5">
                        Policy Requirements
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {request.aiAnalysis.policyDecisions.map((pd, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-lg bg-[#F0EFE7] text-[#252B27] text-[11px] font-medium border border-[#E9E5D9]"
                            title={pd.reason}
                          >
                            {pd.policyId}: {pd.label || pd.policyName} ({pd.status || pd.result})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Previous Approvals */}
                  {previousApprovals.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#777E78] mb-1.5">
                        Previous Completed Steps
                      </p>
                      <div className="space-y-1.5">
                        {previousApprovals.map((prev) => (
                          <div
                            key={prev.id}
                            className="flex items-center justify-between text-[11px] px-3 py-1.5 rounded-lg bg-[#E9F4ED]/55 text-[#174D3B]"
                          >
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <UserCheck className="w-3.5 h-3.5" />
                              {prev.department}: {prev.completedByName || prev.assignedUserName}
                            </span>
                            <span className="truncate max-w-[200px] text-[#777E78]">{prev.comments || 'Approved'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="pt-4 border-t border-[#E9E5D9] space-y-2.5">
                  <input
                    type="text"
                    placeholder="Add approval comment (recorded in audit history)..."
                    value={commentByTask[task.id] || ''}
                    onChange={(e) => setCommentByTask((p) => ({ ...p, [task.id]: e.target.value }))}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => approveOrCompleteTask(task.id, commentByTask[task.id] || '')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Advance
                    </button>
                    <button
                      onClick={() => {
                        setClarifyModalTask(task);
                        setClarifyText('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5D98B]/55 hover:bg-[#F5D98B]/90 text-[#7A5413] text-xs font-semibold transition-colors"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Request Clarification
                    </button>
                    <button
                      onClick={() => {
                        setRejectModalTask(task);
                        setRejectReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E58B83]/25 hover:bg-[#E58B83]/45 text-[#8E2A23] text-xs font-semibold transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectModalTask)}
        onClose={() => setRejectModalTask(null)}
        title="Reject Approval Request"
        subtitle={rejectModalTask ? `${rejectModalTask.requestId} — ${rejectModalTask.title}` : ''}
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
            <button onClick={() => setRejectModalTask(null)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] text-xs font-semibold">
              Cancel
            </button>
            <button
              onClick={() => {
                if (rejectTask(rejectModalTask.id, rejectReason)) setRejectModalTask(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#B94A48] text-white text-xs font-semibold"
            >
              Confirm Rejection
            </button>
          </div>
        </div>
      </Modal>

      {/* Clarify Modal */}
      <Modal
        isOpen={Boolean(clarifyModalTask)}
        onClose={() => setClarifyModalTask(null)}
        title="Request Clarification"
        subtitle={clarifyModalTask ? `${clarifyModalTask.requestId} — ${clarifyModalTask.title}` : ''}
      >
        <div className="space-y-3">
          <textarea
            rows={3}
            value={clarifyText}
            onChange={(e) => setClarifyText(e.target.value)}
            placeholder="Ask the requester for missing details or vendor quotes..."
            className="w-full text-xs p-3 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setClarifyModalTask(null)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] text-xs font-semibold">
              Cancel
            </button>
            <button
              onClick={() => {
                if (requestClarification(clarifyModalTask.id, clarifyText)) setClarifyModalTask(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
            >
              Send Clarification
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
