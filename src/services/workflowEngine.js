import { ROLES, ROLE_TO_DEPARTMENT } from '../data/constants';
import { evaluatePoliciesForRequest } from './aiAnalysisService';
import { getHoursOverdue } from '../utilities/formatters';

function addHours(isoDate, hours) {
  const d = new Date(isoDate);
  d.setHours(d.getHours() + hours);
  return d.toISOString();
}

export function findAssigneeForDepartment(departmentName, requester, users, departments) {
  if (departmentName === 'Reporting Manager') {
    const mgr = users.find((u) => u.id === requester?.managerId && u.active);
    if (mgr) return mgr;
    return users.find((u) => u.role === ROLES.MANAGER && u.active) || users[0];
  }

  const dept = departments.find((d) => d.name === departmentName);
  if (dept?.headId) {
    const head = users.find((u) => u.id === dept.headId && u.active);
    if (head) return head;
  }

  const roleMatch = Object.entries(ROLE_TO_DEPARTMENT).find(([, dName]) => dName === departmentName)?.[0];
  if (roleMatch) {
    const userByRole = users.find((u) => u.role === roleMatch && u.active);
    if (userByRole) return userByRole;
  }

  return users.find((u) => u.department === departmentName && u.active) || users[0];
}

/**
 * Generates conditional, policy-driven workflow steps for a newly submitted request.
 */
export function generateWorkflowTasksForRequest(request, { users, departments, policies }) {
  const requester = users.find((u) => u.id === request.requesterId);
  const activePolicies = policies.filter((p) => p.active);
  const polFinance = activePolicies.find((p) => p.ruleType === 'budget_limit');
  const polExec = activePolicies.find((p) => p.ruleType === 'executive_threshold');
  const polIT = activePolicies.find((p) => p.ruleType === 'technical_check');
  const polVendor = activePolicies.find((p) => p.ruleType === 'vendor_control');

  const financeLimit = polFinance ? Number(polFinance.thresholdAmount) : 10000;
  const execLimit = polExec ? Number(polExec.thresholdAmount) : 50000;
  const amount = Number(request.amount || 0);

  const steps = [];

  // Step 1: Always start with Reporting Manager unless requester has no manager (e.g. executive)
  if (requester?.managerId || requester?.role === ROLES.EMPLOYEE) {
    steps.push({
      title: 'Reporting Manager Approval',
      department: 'Reporting Manager',
      taskType: 'approval',
      description: `Review business justification and team alignment for "${request.title}".`,
      policyId: 'POL-001',
      slaHours: 24,
    });
  }

  switch (request.category) {
    case 'Leave Request': {
      steps.push({
        title: 'HR Leave Balance & Ledger Update',
        department: 'HR',
        taskType: 'department_task',
        description: 'Verify leave quota and update Nexora HRMS records.',
        policyId: 'POL-001',
        slaHours: 24,
      });
      break;
    }

    case 'HR Request': {
      steps.push({
        title: 'HR People Operations Processing',
        department: 'HR',
        taskType: 'approval',
        description: 'Review HR policy compliance and initiate people operations fulfillment.',
        policyId: 'POL-001',
        slaHours: 24,
      });
      if (/onboard|desk|badge|workspace/i.test(`${request.title} ${request.description}`)) {
        steps.push({
          title: 'Operations Workspace & Badge Setup',
          department: 'Operations',
          taskType: 'department_task',
          description: 'Allocate seating, access badges, and Day-1 logistics.',
          policyId: 'POL-001',
          slaHours: 24,
        });
      }
      break;
    }

    case 'Software Access': {
      steps.push({
        title: 'IT Security & License Verification',
        department: 'IT',
        taskType: polIT ? 'approval' : 'department_task',
        description: 'Verify SSO compliance, security posture, and license pool availability.',
        policyId: polIT?.id || 'POL-006',
        slaHours: 16,
      });
      if (polFinance && amount > financeLimit) {
        steps.push({
          title: 'Finance Software Budget Sign-Off',
          department: 'Finance',
          taskType: 'approval',
          description: `Approve software spend of ₹${amount.toLocaleString('en-IN')} (> ₹${financeLimit.toLocaleString('en-IN')}).`,
          policyId: polFinance.id,
          slaHours: polFinance.escalationHours || 24,
        });
      }
      if (polExec && amount > execLimit) {
        steps.push({
          title: 'Senior Management Authorisation',
          department: 'Management',
          taskType: 'approval',
          description: `Executive sign-off required (> ₹${execLimit.toLocaleString('en-IN')}).`,
          policyId: polExec.id,
          slaHours: polExec.escalationHours || 48,
        });
      }
      break;
    }

    case 'IT Support': {
      steps.push({
        title: 'IT Infrastructure Resolution',
        department: 'IT',
        taskType: 'department_task',
        description: 'Diagnose issue, verify security compliance, and resolve technical request.',
        policyId: polIT?.id || 'POL-006',
        slaHours: 16,
      });
      if (polFinance && amount > financeLimit) {
        steps.push({
          title: 'Finance Hardware Replacement Budget',
          department: 'Finance',
          taskType: 'approval',
          description: `Approve replacement spend exceeding ₹${financeLimit.toLocaleString('en-IN')}.`,
          policyId: polFinance.id,
          slaHours: 24,
        });
      }
      break;
    }

    case 'Travel Request': {
      if (polFinance && amount > financeLimit) {
        steps.push({
          title: 'Finance Travel Budget Approval',
          department: 'Finance',
          taskType: 'approval',
          description: `Verify travel budget allocation of ₹${amount.toLocaleString('en-IN')}.`,
          policyId: polFinance.id,
          slaHours: 24,
        });
      }
      steps.push({
        title: 'Operations Corporate Travel Booking',
        department: 'Operations',
        taskType: 'department_task',
        description: 'Book itinerary via approved corporate travel partner and send confirmations.',
        policyId: polVendor?.id || 'POL-004',
        slaHours: 24,
      });
      break;
    }

    case 'Expense Request': {
      steps.push({
        title: 'Finance Expense & Receipt Audit',
        department: 'Finance',
        taskType: 'approval',
        description: 'Verify receipts, vendor compliance, and schedule reimbursement payout.',
        policyId: polFinance?.id || 'POL-002',
        slaHours: 24,
      });
      if (polExec && amount > execLimit) {
        steps.push({
          title: 'Senior Management Exception Sign-Off',
          department: 'Management',
          taskType: 'approval',
          description: 'Executive sign-off for high-value expense claim.',
          policyId: polExec.id,
          slaHours: 48,
        });
      }
      break;
    }

    case 'Office Equipment':
    case 'Purchase Request': {
      if (request.category === 'Purchase Request' && /laptop|server|gpu|monitor|workstation|hardware|software|macbook|pc/i.test(`${request.title} ${request.description}`)) {
        steps.push({
          title: 'IT Technical Specification Check',
          department: 'IT',
          taskType: 'department_task',
          description: 'Verify hardware compatibility, security standards, and spare inventory.',
          policyId: polIT?.id || 'POL-006',
          slaHours: 16,
        });
      }
      if (polVendor || request.category === 'Purchase Request' || request.category === 'Office Equipment') {
        steps.push({
          title: 'Procurement Vendor & Quote Verification',
          department: 'Procurement',
          taskType: 'department_task',
          description: `Validate approved vendor (${request.vendor || 'TBD'}) and comparative quotation.`,
          policyId: polVendor?.id || 'POL-004',
          slaHours: 24,
        });
      }
      if (polFinance && amount > financeLimit) {
        steps.push({
          title: 'Finance Budget Approval',
          department: 'Finance',
          taskType: 'approval',
          description: `Verify departmental budget for ₹${amount.toLocaleString('en-IN')} (> ₹${financeLimit.toLocaleString('en-IN')}).`,
          policyId: polFinance.id,
          slaHours: polFinance.escalationHours || 24,
        });
      }
      if (polExec && amount > execLimit) {
        steps.push({
          title: 'Senior Management Final Authorisation',
          department: 'Management',
          taskType: 'approval',
          description: `Executive authorisation required because spend exceeds ₹${execLimit.toLocaleString('en-IN')}.`,
          policyId: polExec.id,
          slaHours: polExec.escalationHours || 48,
        });
      }
      steps.push({
        title: request.category === 'Office Equipment' ? 'Operations Delivery & Asset Setup' : 'Procurement PO Execution & Delivery',
        department: request.category === 'Office Equipment' ? 'Operations' : 'Procurement',
        taskType: 'department_task',
        description: 'Issue Purchase Order, confirm vendor dispatch, and complete handover.',
        policyId: polVendor?.id || 'POL-004',
        slaHours: 48,
      });
      break;
    }

    default: {
      steps.push({
        title: 'Operations Execution & Fulfillment',
        department: 'Operations',
        taskType: 'department_task',
        description: 'Coordinate required workplace resources and complete request.',
        policyId: 'POL-001',
        slaHours: 24,
      });
      if (polFinance && amount > financeLimit) {
        steps.push({
          title: 'Finance Budget Check',
          department: 'Finance',
          taskType: 'approval',
          description: 'Review spend exceeding departmental limit.',
          policyId: polFinance.id,
          slaHours: 24,
        });
      }
    }
  }

  const now = request.createdAt || new Date().toISOString();
  const baseStamp = Date.now().toString().slice(-4);

  return steps.map((step, index) => {
    const assignee = findAssigneeForDepartment(step.department, requester, users, departments);
    const isFirst = index === 0;
    return {
      id: `TSK-${baseStamp}${index + 1}`,
      requestId: request.id,
      stepOrder: index + 1,
      title: step.title,
      department: step.department,
      assignedUserId: assignee?.id || 'USR-001',
      assignedUserName: assignee?.name || 'System Queue',
      description: step.description,
      taskType: step.taskType,
      status: isFirst ? (step.taskType === 'approval' ? 'Pending Approval' : 'In Progress') : 'Waiting',
      priority: request.priority || 'Medium',
      createdAt: now,
      dueAt: addHours(now, step.slaHours || 24),
      completedAt: null,
      comments: '',
      policyId: step.policyId,
    };
  });
}

export function computeRequestProgress(tasksForRequest) {
  if (!tasksForRequest || tasksForRequest.length === 0) return 0;
  const completedCount = tasksForRequest.filter(
    (t) => t.status === 'Completed' || t.status === 'Approved'
  ).length;
  return Math.round((completedCount / tasksForRequest.length) * 100);
}

export function detectBottlenecks(requests, tasks, departments) {
  const nowIso = '2026-12-20T02:30:00+05:30';
  const activeTaskStatuses = ['Pending Approval', 'In Progress', 'Delayed', 'Escalated', 'Clarification Requested'];

  const deptMap = {};
  departments.forEach((d) => {
    deptMap[d.name] = {
      department: d.name,
      delayedCount: 0,
      totalDelayHours: 0,
      pendingCount: 0,
      delayedRequests: [],
    };
  });

  tasks.forEach((task) => {
    if (!activeTaskStatuses.includes(task.status)) return;
    const deptKey = deptMap[task.department] ? task.department : 'Operations';
    deptMap[deptKey].pendingCount += 1;

    const req = requests.find((r) => r.id === task.requestId);
    const overdueHours = getHoursOverdue(task.dueAt, nowIso);
    const isDelayed = task.status === 'Delayed' || task.status === 'Escalated' || overdueHours > 0;

    if (isDelayed) {
      const effectiveDelay = Math.max(overdueHours, task.status === 'Delayed' ? 18 : 6);
      deptMap[deptKey].delayedCount += 1;
      deptMap[deptKey].totalDelayHours += effectiveDelay;
      deptMap[deptKey].delayedRequests.push({
        requestId: task.requestId,
        requestTitle: req?.title || task.requestId,
        taskTitle: task.title,
        assignedUserName: task.assignedUserName,
        delayHours: effectiveDelay,
        status: task.status,
      });
    }
  });

  return Object.values(deptMap)
    .filter((item) => item.delayedCount > 0 || item.pendingCount > 0)
    .map((item) => {
      const avgDelayHours = item.delayedCount > 0 ? Math.round(item.totalDelayHours / item.delayedCount) : 0;
      let suggestion = `Maintain 4h SLA reminders for ${item.department} queue.`;
      if (item.department === 'Finance') {
        suggestion = 'Send an automatic reminder after 4 hours and escalate to the Finance Head after 24 hours.';
      } else if (item.department === 'Management') {
        suggestion = 'Enable delegate approver rules for routine high-value renewals or set 24h executive digest alerts.';
      } else if (item.department === 'Procurement') {
        suggestion = 'Pre-cache approved vendor rate cards to skip manual quote comparison for standard items.';
      } else if (item.department === 'IT') {
        suggestion = 'Automate license pool checks before queuing manual security review.';
      }
      return {
        ...item,
        avgDelayHours,
        suggestion,
      };
    })
    .sort((a, b) => b.delayedCount - a.delayedCount || b.avgDelayHours - a.avgDelayHours);
}

export function buildPolicySummaryForRequest(requestDraft, policies) {
  return evaluatePoliciesForRequest(requestDraft, policies);
}
