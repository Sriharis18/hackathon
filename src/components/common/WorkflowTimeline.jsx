import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  HelpCircle,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { StatusBadge, PriorityBadge } from './StatusBadge';
import { formatDateTime } from '../../utilities/formatters';
import Modal from './Modal';

export default function WorkflowTimeline({ request, tasks }) {
  const {
    policies,
    canUserActOnTask,
    canUserClaimTask,
    claimTask,
    approveOrCompleteTask,
    rejectTask,
    requestClarification,
  } = useApp();

  const [commentMap, setCommentMap] = useState({});
  const [rejectModalTask, setRejectModalTask] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [clarifyModalTask, setClarifyModalTask] = useState(null);
  const [clarifyText, setClarifyText] = useState('');

  const sortedTasks = [...tasks].sort((a, b) => a.stepOrder - b.stepOrder);

  const getStepIcon = (status) => {
    switch (status) {
      case 'Completed':
      case 'Approved':
        return <CheckCircle2 className="w-5 h-5 text-[#22966B]" />;
      case 'Rejected':
        return <XCircle className="w-5 h-5 text-[#B94A48]" />;
      case 'Delayed':
      case 'Escalated':
        return <AlertTriangle className="w-5 h-5 text-[#D96B43]" />;
      case 'Clarification Requested':
        return <HelpCircle className="w-5 h-5 text-[#C7852B]" />;
      case 'In Progress':
      case 'Pending Approval':
        return <Clock className="w-5 h-5 text-[#174D3B] animate-pulse" />;
      default:
        return <Clock className="w-5 h-5 text-[#777E78]" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Initial Employee Submission Node */}
      <div className="relative pl-10">
        <div className="absolute left-3.5 top-8 bottom-0 w-0.5 bg-[#A8C8B5]/60" />
        <div className="absolute left-0 top-1.5 w-7 h-7 rounded-full bg-[#E9F4ED] border-2 border-[#22966B] flex items-center justify-center">
          <CheckCircle2 className="w-4 h-4 text-[#174D3B]" />
        </div>
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#22966B]">
                Step 0 • Origin
              </span>
              <h4 className="text-sm font-bold text-[#252B27]">
                Employee Submission — {request.requesterName}
              </h4>
            </div>
            <StatusBadge status="Completed" size="xs" />
          </div>
          <p className="text-xs text-[#777E78] mt-1">
            Submitted on {formatDateTime(request.createdAt)} from {request.requesterDepartment} Department.
          </p>
        </div>
      </div>

      {/* Generated Workflow Steps */}
      {sortedTasks.map((task, idx) => {
        const isLast = idx === sortedTasks.length - 1;
        const policy = policies.find((p) => p.id === task.policyId);
        const canAct = canUserActOnTask(task, request);
        const canClaim = canUserClaimTask(task);
        const isActive = ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(task.status);

        return (
          <div key={task.id} className="relative pl-10">
            {!isLast && (
              <div
                className={`absolute left-3.5 top-8 bottom-0 w-0.5 ${
                  task.status === 'Completed' ? 'bg-[#22966B]' : 'bg-[#E9E5D9]'
                }`}
              />
            )}
            <div
              className={`absolute left-0 top-1.5 w-7 h-7 rounded-full flex items-center justify-center border-2 ${
                task.status === 'Completed'
                  ? 'bg-[#E9F4ED] border-[#22966B]'
                  : task.status === 'Rejected'
                  ? 'bg-[#E58B83]/20 border-[#B94A48]'
                  : isActive
                  ? 'bg-[#F5D98B]/50 border-[#174D3B]'
                  : 'bg-[#F0EFE7] border-[#E9E5D9]'
              }`}
            >
              {getStepIcon(task.status)}
            </div>

            <div
              className={`rounded-2xl p-4 border transition-all ${
                isActive
                  ? 'bg-white border-[#22966B] shadow-elevated ring-1 ring-[#22966B]/20'
                  : 'bg-white/90 border-[#E9E5D9] shadow-card'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[#777E78] bg-[#F0EFE7] px-2 py-0.5 rounded">
                      {task.id}
                    </span>
                    <span className="text-xs font-semibold text-[#174D3B] bg-[#E9F4ED] px-2 py-0.5 rounded-md">
                      {task.department}
                    </span>
                    {task.parallelGroup && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F5D98B]/50 text-[#7A5413] border border-[#E89A55]/40">
                        Parallel Check
                      </span>
                    )}
                    {task.assignmentMode === 'department_queue' && !task.claimedBy && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F0EFE7] text-[#174D3B] border border-[#A8C8B5]">
                        Department Queue (Open)
                      </span>
                    )}
                    {task.reassignedAt && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#E89A55]/20 text-[#9A4815]">
                        Backup Reassigned
                      </span>
                    )}
                    <PriorityBadge priority={task.priority} />
                  </div>
                  <h4 className="text-sm font-bold text-[#252B27] mt-1.5">
                    Step {task.stepOrder}: {task.title}
                  </h4>
                  <p className="text-xs text-[#777E78] mt-0.5">{task.description}</p>
                </div>
                <StatusBadge status={task.status} />
              </div>

              <div className="mt-3 pt-3 border-t border-[#F0EFE7] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[#777E78]">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#174D3B]" />
                  <span>
                    {task.claimedByName ? 'Claimed by: ' : 'Assignee: '}
                    <strong className="text-[#252B27]">{task.claimedByName || task.assignedUserName}</strong>
                  </span>
                </div>
                <div>
                  {task.claimedAt ? (
                    <span>Claimed: <span className="text-[#252B27]">{formatDateTime(task.claimedAt)}</span></span>
                  ) : (
                    <span>Created: <span className="text-[#252B27]">{formatDateTime(task.createdAt)}</span></span>
                  )}
                </div>
                <div>
                  {task.completedAt ? (
                    <span>
                      Completed{task.completedByName ? ` by ${task.completedByName}` : ''}:{' '}
                      <strong className="text-[#22966B]">{formatDateTime(task.completedAt)}</strong>
                    </span>
                  ) : (
                    <span>
                      SLA Due: <span className="text-[#252B27]">{formatDateTime(task.dueAt)}</span>
                    </span>
                  )}
                </div>
              </div>

              {policy && (
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#174D3B] bg-[#F2F9F5] border border-[#A8C8B5]/50 rounded-lg px-2.5 py-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#22966B]" />
                  <span>
                    <strong>Policy {policy.id}:</strong> {policy.name} — {policy.explanation}
                  </span>
                </div>
              )}

              {task.comments && (
                <div className="mt-2.5 flex items-start gap-2 text-xs bg-[#F7F6F0] border border-[#E9E5D9] rounded-xl px-3 py-2 text-[#252B27]">
                  <MessageSquare className="w-3.5 h-3.5 text-[#777E78] mt-0.5 shrink-0" />
                  <span>{task.comments}</span>
                </div>
              )}

              {/* Inline Action Controls for Authorized Approver / Department */}
              {(canAct || canClaim) && (
                <div className="mt-4 pt-3 border-t border-[#E9E5D9] space-y-2.5">
                  {canAct && (
                    <input
                      type="text"
                      placeholder="Add decision comment or execution note (optional)..."
                      value={commentMap[task.id] || ''}
                      onChange={(e) => setCommentMap((prev) => ({ ...prev, [task.id]: e.target.value }))}
                      className="w-full text-xs px-3 py-2 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {canClaim && (
                      <button
                        onClick={() => claimTask(task.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#22966B] hover:bg-[#197553] text-white text-xs font-semibold transition-colors"
                      >
                        Claim from Queue
                      </button>
                    )}
                    {canAct && (
                      <>
                        <button
                          onClick={() => approveOrCompleteTask(task.id, commentMap[task.id] || '')}
                          className="px-3.5 py-1.5 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold transition-colors"
                        >
                          {task.taskType === 'approval' ? 'Approve & Advance' : 'Complete Department Task'}
                        </button>
                        <button
                          onClick={() => {
                            setClarifyModalTask(task);
                            setClarifyText('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#F5D98B]/50 hover:bg-[#F5D98B]/80 text-[#7A5413] text-xs font-semibold transition-colors"
                        >
                          Request Clarification
                        </button>
                        <button
                          onClick={() => {
                            setRejectModalTask(task);
                            setRejectReason('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#E58B83]/25 hover:bg-[#E58B83]/45 text-[#8E2A23] text-xs font-semibold transition-colors"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectModalTask)}
        onClose={() => setRejectModalTask(null)}
        title="Reject Request & Stop Workflow"
        subtitle={rejectModalTask ? `${rejectModalTask.requestId} — ${rejectModalTask.title}` : ''}
      >
        <div className="space-y-4">
          <p className="text-xs text-[#777E78]">
            Rejecting this step will stop the workflow immediately, notify the requester, and create an immutable audit entry.
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#252B27] mb-1.5">
              Mandatory Rejection Reason *
            </label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain policy violation, budget constraint, or missing justification..."
              className="w-full text-sm px-3 py-2.5 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#B94A48]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setRejectModalTask(null)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F0EFE7] text-[#252B27] hover:bg-[#E9E5D9]"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (rejectTask(rejectModalTask.id, rejectReason)) {
                  setRejectModalTask(null);
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#B94A48] text-white hover:bg-[#993836]"
            >
              Confirm Rejection
            </button>
          </div>
        </div>
      </Modal>

      {/* Clarification Modal */}
      <Modal
        isOpen={Boolean(clarifyModalTask)}
        onClose={() => setClarifyModalTask(null)}
        title="Request Clarification"
        subtitle={clarifyModalTask ? `${clarifyModalTask.requestId} — ${clarifyModalTask.title}` : ''}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#252B27] mb-1.5">
              Question or Missing Information *
            </label>
            <textarea
              rows={3}
              value={clarifyText}
              onChange={(e) => setClarifyText(e.target.value)}
              placeholder="e.g., Please attach comparative vendor quote or confirm cost center code..."
              className="w-full text-sm px-3 py-2.5 rounded-xl bg-white border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setClarifyModalTask(null)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F0EFE7] text-[#252B27] hover:bg-[#E9E5D9]"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (requestClarification(clarifyModalTask.id, clarifyText)) {
                  setClarifyModalTask(null);
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#174D3B] text-white hover:bg-[#113A2C]"
            >
              Send Clarification Request
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
