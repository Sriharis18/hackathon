const { withTransaction } = require('../config/database');
const requestModel = require('../models/requestModel');
const workflowModel = require('../models/workflowModel');
const taskModel = require('../models/taskModel');
const approvalModel = require('../models/approvalModel');
const policyEngine = require('./policyEngine');
const auditService = require('./auditService');
const notificationService = require('./notificationService');
const { generatePONumber } = require('../utils/generateRequestId');
const { AppError } = require('../middleware/errorHandler');

function addHoursDate(baseDate, hours) {
  const d = new Date(baseDate);
  d.setHours(d.getHours() + hours);
  return d;
}

/**
 * Resolves assignee with Out-of-Office & Backup Delegate fallback.
 * Non-approval operational tasks route to department_queue so any
 * authorised department member can claim them cleanly.
 */
async function resolveDepartmentAndAssignee(connection, departmentName, requester, { approvalRequired = true } = {}) {
  const normalizedName = departmentName === 'Reporting Manager' ? requester.department_name : departmentName;
  const [deptRows] = await connection.query(
    'SELECT * FROM departments WHERE LOWER(department_name) = LOWER(?) LIMIT 1',
    [normalizedName]
  );
  const dept = deptRows[0];

  // Operational tasks go into Department Queue unless approval is strictly required
  if (!approvalRequired && dept) {
    return {
      departmentId: dept.id,
      departmentLabel: dept.department_name,
      assignmentMode: 'department_queue',
      assigneeId: null,
      assigneeName: `${dept.department_name} Queue`,
      reroutedFrom: null,
    };
  }

  // Helper to resolve OOO delegation
  const checkDelegate = async (userRow) => {
    if (!userRow) return null;
    if (userRow.is_out_of_office) {
      const delegateId = userRow.backup_delegate_id || dept?.backup_head_id || null;
      if (delegateId && delegateId !== userRow.id) {
        const [delRows] = await connection.query(
          "SELECT id, full_name, department_id FROM users WHERE id = ? AND account_status = 'active' LIMIT 1",
          [delegateId]
        );
        if (delRows.length > 0) {
          return {
            assigneeId: delRows[0].id,
            assigneeName: delRows[0].full_name,
            departmentId: dept ? dept.id : delRows[0].department_id,
            reroutedFrom: userRow.full_name,
          };
        }
      }
    }
    return {
      assigneeId: userRow.id,
      assigneeName: userRow.full_name,
      departmentId: dept ? dept.id : userRow.department_id,
      reroutedFrom: null,
    };
  };

  if (departmentName === 'Reporting Manager') {
    if (requester.reporting_manager_id) {
      const [mgrRows] = await connection.query(
        "SELECT id, full_name, department_id, is_out_of_office, backup_delegate_id FROM users WHERE id = ? AND account_status = 'active' LIMIT 1",
        [requester.reporting_manager_id]
      );
      if (mgrRows.length > 0) {
        const resolved = await checkDelegate(mgrRows[0]);
        return {
          departmentId: mgrRows[0].department_id,
          departmentLabel: 'Reporting Manager',
          assignmentMode: 'assigned',
          ...resolved,
        };
      }
    }
    const [fallbackMgr] = await connection.query(
      `SELECT u.id, u.full_name, u.department_id, u.is_out_of_office, u.backup_delegate_id
       FROM users u JOIN roles r ON u.role_id = r.id
       WHERE r.role_name = 'reporting_manager' AND u.account_status = 'active'
       LIMIT 1`
    );
    if (fallbackMgr.length > 0) {
      const resolved = await checkDelegate(fallbackMgr[0]);
      return {
        departmentId: fallbackMgr[0].department_id,
        departmentLabel: 'Reporting Manager',
        assignmentMode: 'assigned',
        ...resolved,
      };
    }
  }

  if (dept && dept.department_head_id) {
    const [headRows] = await connection.query(
      "SELECT id, full_name, department_id, is_out_of_office, backup_delegate_id FROM users WHERE id = ? AND account_status = 'active' LIMIT 1",
      [dept.department_head_id]
    );
    if (headRows.length > 0) {
      const resolved = await checkDelegate(headRows[0]);
      return {
        departmentId: dept.id,
        departmentLabel: dept.department_name,
        assignmentMode: 'assigned',
        ...resolved,
      };
    }
  }

  if (dept) {
    const [memberRows] = await connection.query(
      "SELECT id, full_name, department_id, is_out_of_office, backup_delegate_id FROM users WHERE department_id = ? AND account_status = 'active' ORDER BY id ASC LIMIT 1",
      [dept.id]
    );
    if (memberRows.length > 0) {
      const resolved = await checkDelegate(memberRows[0]);
      return {
        departmentId: dept.id,
        departmentLabel: dept.department_name,
        assignmentMode: 'assigned',
        ...resolved,
      };
    }
  }

  return {
    departmentId: dept ? dept.id : requester.department_id,
    departmentLabel: dept ? dept.department_name : requester.department_name,
    assignmentMode: 'assigned',
    assigneeId: requester.reporting_manager_id || requester.id,
    assigneeName: 'Department Queue',
    reroutedFrom: null,
  };
}

/**
 * Generates hybrid sequential + parallel workflow steps using active policies.
 */
async function buildWorkflowSteps(connection, requestData, requester) {
  const policyEval = await policyEngine.evaluatePolicies({
    category: requestData.request_category,
    amount: requestData.requested_amount,
    vendorName: requestData.vendor_name,
    quotesCount: requestData.quotes_count || 0,
    requesterDeptId: requester.department_id,
    description: requestData.request_description || '',
    connection,
  });

  const amount = Number(policyEval.combined7DayAmount || requestData.requested_amount || 0);
  const category = requestData.request_category;
  const textBlob = `${requestData.request_title} ${requestData.request_description}`.toLowerCase();

  const financeRule = policyEval.policyDecisions.find(
    (d) => (d.requiredDepartment === 'Finance' && (d.result === 'Required' || d.result.includes('Flagged')))
  );
  const mgmtRule = policyEval.policyDecisions.find((d) => d.requiredDepartment === 'Management' && d.result === 'Required');
  const itRule = policyEval.policyDecisions.find((d) => d.requiredDepartment === 'IT' && (d.result === 'Required' || d.result.includes('Security')));
  const vendorRule = policyEval.policyDecisions.find((d) => d.policyId === 'P-03' || d.policyId === 'P-02');

  const steps = [];

  if (requester.reporting_manager_id || requester.role_name === 'employee') {
    steps.push({
      title: 'Reporting Manager Approval',
      departmentName: 'Reporting Manager',
      approvalRequired: true,
      parallelGroup: null,
      description: `Review business justification and workload alignment for "${requestData.request_title}".`,
      policyRef: 'POL-001',
      slaHours: 24,
    });
  }

  switch (category) {
    case 'Leave Request': {
      steps.push({
        title: 'HR Leave Balance & Ledger Update',
        departmentName: 'HR',
        approvalRequired: false,
        parallelGroup: null,
        description: 'Verify leave quota and update Nexora HRMS records (Department Queue).',
        policyRef: 'POL-001',
        slaHours: 24,
      });
      break;
    }

    case 'HR Request': {
      steps.push({
        title: 'HR People Operations Review',
        departmentName: 'HR',
        approvalRequired: true,
        parallelGroup: null,
        description: 'Verify HR policy compliance and initiate people operations fulfillment.',
        policyRef: 'POL-001',
        slaHours: 24,
      });
      if (/onboard|desk|badge|workspace/.test(textBlob)) {
        steps.push({
          title: 'Operations Workspace & Badge Allocation',
          departmentName: 'Operations',
          approvalRequired: false,
          parallelGroup: null,
          description: 'Allocate seating, RFID badges, and Day-1 workplace logistics (Department Queue).',
          policyRef: 'POL-001',
          slaHours: 24,
        });
      }
      break;
    }

    case 'Software Access': {
      steps.push({
        title: 'IT Security & License Verification',
        departmentName: 'IT',
        approvalRequired: true,
        parallelGroup: null,
        description: 'Verify SSO security posture and license pool availability.',
        policyRef: itRule?.policyId || 'POL-006',
        slaHours: itRule?.escalationHours || 16,
      });
      if (financeRule) {
        steps.push({
          title: 'Finance Software Budget Approval',
          departmentName: 'Finance',
          approvalRequired: true,
          parallelGroup: null,
          description: financeRule.reason,
          policyRef: financeRule.policyId,
          slaHours: financeRule.escalationHours || 24,
        });
      }
      if (mgmtRule) {
        steps.push({
          title: 'Senior Management Executive Authorisation',
          departmentName: 'Management',
          approvalRequired: true,
          parallelGroup: null,
          description: mgmtRule.reason,
          policyRef: mgmtRule.policyId,
          slaHours: mgmtRule.escalationHours || 48,
        });
      }
      break;
    }

    case 'IT Support': {
      steps.push({
        title: 'IT Infrastructure & Security Resolution',
        departmentName: 'IT',
        approvalRequired: false,
        parallelGroup: null,
        description: 'Diagnose issue, verify endpoint security compliance, and resolve ticket (Department Queue).',
        policyRef: itRule?.policyId || 'POL-006',
        slaHours: 16,
      });
      if (financeRule) {
        steps.push({
          title: 'Finance Hardware Replacement Approval',
          departmentName: 'Finance',
          approvalRequired: true,
          parallelGroup: null,
          description: financeRule.reason,
          policyRef: financeRule.policyId,
          slaHours: 24,
        });
      }
      break;
    }

    case 'Travel Request': {
      if (financeRule) {
        steps.push({
          title: 'Finance Travel Budget Approval',
          departmentName: 'Finance',
          approvalRequired: true,
          parallelGroup: null,
          description: financeRule.reason,
          policyRef: financeRule.policyId,
          slaHours: 24,
        });
      }
      steps.push({
        title: 'Operations Corporate Travel Booking',
        departmentName: 'Operations',
        approvalRequired: false,
        parallelGroup: null,
        description: 'Book corporate itinerary via approved travel vendor (Department Queue).',
        policyRef: vendorRule?.policyId || 'POL-004',
        slaHours: 24,
      });
      break;
    }

    case 'Expense Request': {
      steps.push({
        title: 'Finance Expense & Receipt Audit',
        departmentName: 'Finance',
        approvalRequired: true,
        parallelGroup: null,
        description: 'Verify receipts, approved vendor compliance, and authorise payout.',
        policyRef: financeRule?.policyId || 'POL-002',
        slaHours: 24,
      });
      if (mgmtRule) {
        steps.push({
          title: 'Senior Management High-Value Sign-Off',
          departmentName: 'Management',
          approvalRequired: true,
          parallelGroup: null,
          description: mgmtRule.reason,
          policyRef: mgmtRule.policyId,
          slaHours: 48,
        });
      }
      break;
    }

    case 'Office Equipment':
    case 'Purchase Request': {
      const needsIT = category === 'Purchase Request' && /laptop|server|gpu|monitor|workstation|hardware|software|macbook|pc|dev/.test(textBlob);
      const parallelGroup = needsIT ? 'TECH_VENDOR_VERIFY' : null;

      // Parallel independent checks: IT Technical Verification + Procurement Vendor Verification
      if (needsIT) {
        steps.push({
          title: 'IT Technical Specification Verification',
          departmentName: 'IT',
          approvalRequired: false,
          parallelGroup,
          description: 'Verify hardware standards, MDM readiness, and spare IT inventory (Parallel Queue).',
          policyRef: itRule?.policyId || 'POL-006',
          slaHours: 16,
        });
      }
      steps.push({
        title: 'Procurement Vendor & Quote Verification',
        departmentName: 'Procurement',
        approvalRequired: false,
        parallelGroup,
        description: `Verify approved vendor (${requestData.vendor_name || 'Vendor TBD'}) and competitive quotation${parallelGroup ? ' (Parallel Queue)' : ' (Department Queue)'}.`,
        policyRef: vendorRule?.policyId || 'POL-004',
        slaHours: 24,
      });
      if (financeRule || amount > 100000) {
        steps.push({
          title: 'Finance Head Budget Approval (P-01C / P-04)',
          departmentName: 'Finance',
          approvalRequired: true,
          parallelGroup: null,
          description: financeRule?.reason || `Verify departmental budget for ₹${amount.toLocaleString('en-IN')}.`,
          policyRef: financeRule?.policyId || 'P-01C',
          slaHours: financeRule?.escalationHours || 24,
        });
      }
      if (mgmtRule || amount > 500000) {
        steps.push({
          title: 'Director Final Authorisation (> ₹5,00,000 P-01D)',
          departmentName: 'Management',
          approvalRequired: true,
          parallelGroup: null,
          description: mgmtRule?.reason || `Director authorisation required because ₹${amount.toLocaleString('en-IN')} exceeds ₹5,00,000 limit.`,
          policyRef: mgmtRule?.policyId || 'P-01D',
          slaHours: mgmtRule?.escalationHours || 48,
        });
      }
      steps.push({
        title: category === 'Office Equipment' ? 'Operations Delivery & Asset Setup' : 'Procurement Execution & PO Issuance',
        departmentName: category === 'Office Equipment' ? 'Operations' : 'Procurement',
        approvalRequired: false,
        parallelGroup: null,
        description: 'Generate simulated Purchase Order, dispatch asset, and confirm delivery (Department Queue).',
        policyRef: vendorRule?.policyId || 'POL-004',
        slaHours: 48,
      });
      break;
    }

    default: {
      steps.push({
        title: 'Operations Execution & Fulfillment',
        departmentName: 'Operations',
        approvalRequired: false,
        parallelGroup: null,
        description: 'Coordinate required workplace resources and close request (Department Queue).',
        policyRef: 'POL-001',
        slaHours: 24,
      });
      if (financeRule) {
        steps.push({
          title: 'Finance Budget Check',
          departmentName: 'Finance',
          approvalRequired: true,
          parallelGroup: null,
          description: financeRule.reason,
          policyRef: financeRule.policyId,
          slaHours: 24,
        });
      }
    }
  }

  return { steps, policyEval };
}

function canActorManageTask(actor, task, request) {
  if (!actor || !task || !request) return false;
  if (['super_admin', 'company_admin'].includes(actor.role_name)) return true;

  // Prevent employee from approving their own request
  if (request.requester_id === actor.id && task.approval_required) return false;

  // Approval tasks are restricted strictly to designated approvers
  if (task.approval_required) {
    if (task.assigned_user_id === actor.id) return true;
    if (actor.role_name !== 'employee' && task.department_id === actor.department_id) {
      if (task.task_title.includes('Reporting Manager') && actor.role_name !== 'reporting_manager') {
        return false;
      }
      return true;
    }
    return false;
  }

  // Operational department_queue tasks: must be claimed by actor (or dept member if already assigned)
  if (task.assignment_mode === 'department_queue') {
    return actor.role_name !== 'employee' && task.department_id === actor.department_id;
  }
  if (task.assigned_user_id === actor.id) return true;
  if (actor.role_name !== 'employee' && task.department_id === actor.department_id && !task.claimed_by) return true;

  return false;
}

/**
 * Transactional Department Queue Claiming (prevents race conditions with FOR UPDATE).
 */
async function claimTask(taskId, actor) {
  const result = await withTransaction(async (connection) => {
    const [rows] = await connection.query(
      `SELECT wt.*, d.department_name, r.request_number, r.request_title
       FROM workflow_tasks wt
       JOIN departments d ON wt.department_id = d.id
       JOIN requests r ON wt.request_id = r.id
       WHERE wt.id = ? FOR UPDATE`,
      [taskId]
    );
    const task = rows[0];
    if (!task) throw new AppError('Task not found.', 404);

    if (task.approval_required) {
      throw new AppError('Approval-only tasks cannot be claimed from a pool; they belong to designated approvers.', 403);
    }
    if (!['in_progress', 'delayed', 'escalated'].includes(task.task_status)) {
      throw new AppError(`Task cannot be claimed in status "${task.task_status}".`, 409);
    }
    const isAdmin = ['super_admin', 'company_admin'].includes(actor.role_name);
    if (!isAdmin && (actor.role_name === 'employee' || actor.department_id !== task.department_id)) {
      throw new AppError(`Only authorised members of ${task.department_name} can claim this task.`, 403);
    }

    if (task.claimed_by || task.assigned_user_id) {
      const [claimer] = await connection.query('SELECT full_name FROM users WHERE id = ? LIMIT 1', [
        task.claimed_by || task.assigned_user_id,
      ]);
      throw new AppError(
        `Task has already been claimed by ${claimer[0]?.full_name || 'another user'}.`,
        409
      );
    }

    const now = new Date();
    await taskModel.updateTask(connection, task.id, {
      claimed_by: actor.id,
      claimed_at: now,
      assigned_user_id: actor.id,
      assignment_mode: 'assigned',
    });

    await requestModel.updateRoutingState(connection, task.request_id, {
      current_department_id: task.department_id,
      current_assigned_user_id: actor.id,
    });

    await auditService.logAction(connection, {
      request_id: task.request_id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: actor.id,
      action_type: 'Task Claimed',
      action_description: `${actor.full_name} (${task.department_name}) claimed "${task.task_title}" from the department queue.`,
      previous_status: 'Department Queue',
      new_status: 'Claimed',
      policy_reference: task.policy_reference,
    });

    return {
      taskId: task.id,
      requestNumber: task.request_number,
      claimedBy: actor.full_name,
    };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.requestNumber });
  return result;
}

async function activateTasksAndNotify(connection, request, completedTask, nextTasksToActivate, actor, isApproval) {
  const firstNext = nextTasksToActivate[0];

  for (const nt of nextTasksToActivate) {
    const nextTaskStatus = nt.approval_required ? 'waiting_approval' : 'in_progress';
    await taskModel.updateTask(connection, nt.id, {
      task_status: nextTaskStatus,
      started_at: new Date(),
    });

    if (nt.approval_required && nt.assigned_user_id) {
      await approvalModel.upsertDecision(connection, {
        request_id: request.id,
        workflow_id: nt.workflow_id,
        task_id: nt.id,
        approver_id: nt.assigned_user_id,
        approval_status: 'pending',
      });
    }

    if (nt.assigned_user_id) {
      await notificationService.sendNotification(connection, {
        recipient_id: nt.assigned_user_id,
        request_id: request.id,
        notification_title: nt.approval_required
          ? `Approval Required: ${request.request_number}`
          : `New Task Assigned: ${request.request_number}`,
        notification_message: `${request.request_title} is now active in ${nt.department_name} (${nt.task_title}).`,
        notification_type: nt.approval_required ? 'Approval Required' : 'New Request Assigned',
      });
    } else {
      // Broadcast queue notification to all active members of that department
      const [deptMembers] = await connection.query(
        `SELECT u.id FROM users u JOIN roles r ON u.role_id = r.id
         WHERE u.department_id = ? AND u.account_status = 'active' AND r.role_name != 'employee'`,
        [nt.department_id]
      );
      for (const m of deptMembers) {
        await notificationService.sendNotification(connection, {
          recipient_id: m.id,
          request_id: request.id,
          notification_title: `Department Queue Task: ${request.request_number}`,
          notification_message: `"${nt.task_title}" is open to claim in the ${nt.department_name} Queue.`,
          notification_type: 'New Request Assigned',
        });
      }
    }
  }

  const nextReqStatus = nextTasksToActivate.some((t) => t.approval_required)
    ? 'Waiting for Department'
    : 'In Progress';

  await requestModel.updateRoutingState(connection, request.id, {
    current_status: nextReqStatus,
    current_department_id: firstNext.department_id,
    current_assigned_user_id: firstNext.assigned_user_id || null,
    delay_reason: null,
  });

  await workflowModel.updateProgress(connection, completedTask.workflow_id, {
    current_step: firstNext.task_order,
  });

  const stageNames = nextTasksToActivate.map((t) => t.department_name).join(' & ');
  await notificationService.sendNotification(connection, {
    recipient_id: request.requester_id,
    request_id: request.id,
    notification_title: `Progress Update on ${request.request_number}`,
    notification_message: `${actor.full_name} (${completedTask.department_name}) completed "${completedTask.task_title}". Routed to ${stageNames}.`,
    notification_type: isApproval || completedTask.approval_required ? 'Request Approved' : 'Department Task Completed',
  });
}

async function advanceWorkflowAtTask(taskId, actor, { comment = '', poNumber = null, isApproval = false } = {}) {
  const result = await withTransaction(async (connection) => {
    const [taskRows] = await connection.query(
      `SELECT wt.*, d.department_name FROM workflow_tasks wt
       JOIN departments d ON wt.department_id = d.id
       WHERE wt.id = ? FOR UPDATE`,
      [taskId]
    );
    const task = taskRows[0];
    if (!task) throw new AppError('Workflow task not found.', 404);

    const request = await requestModel.findByIdOrNumber(task.request_id, connection);
    if (!request) throw new AppError('Parent request not found.', 404);

    if (!['waiting_approval', 'in_progress', 'delayed', 'escalated'].includes(task.task_status)) {
      throw new AppError(`Task has already been processed (current status: ${task.task_status}).`, 409);
    }

    if (!canActorManageTask(actor, task, request)) {
      throw new AppError('You are not authorised to complete or approve this workflow step.', 403);
    }

    // Require operational department_queue task to be claimed (auto-claim cleanly if actor is completing directly from queue, or preserve claim timestamp)
    const now = new Date();
    const prevReqStatus = request.current_status;
    let finalPo = poNumber;
    if (!finalPo && task.department_name === 'Procurement' && task.task_title.toLowerCase().includes('execution')) {
      finalPo = generatePONumber();
    }

    const effectiveComment =
      comment ||
      (finalPo ? `Purchase Order ${finalPo} generated and executed.` : isApproval ? 'Approved.' : 'Verified and completed.');

    await taskModel.updateTask(connection, task.id, {
      task_status: 'completed',
      task_comment: effectiveComment,
      po_number: finalPo || task.po_number,
      completed_by: actor.id,
      claimed_by: task.claimed_by || (!task.approval_required ? actor.id : null),
      claimed_at: task.claimed_at || (!task.approval_required ? now : null),
      assigned_user_id: task.assigned_user_id || actor.id,
      assignment_mode: 'assigned',
      completed_at: now,
    });

    if (task.approval_required || isApproval) {
      await approvalModel.upsertDecision(connection, {
        request_id: request.id,
        workflow_id: task.workflow_id,
        task_id: task.id,
        approver_id: actor.id,
        approval_status: 'approved',
        approval_comment: effectiveComment,
      });
    }

    await auditService.logAction(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: actor.id,
      action_type: isApproval || task.approval_required ? 'Approval Granted' : 'Department Task Completed',
      action_description: `${task.task_title} completed by ${actor.full_name}: "${effectiveComment}"`,
      previous_status: prevReqStatus,
      new_status: 'Completed Step',
      policy_reference: task.policy_reference,
    });

    // Check if this task belongs to a parallel group with still-incomplete siblings
    if (task.parallel_group) {
      const [openSiblings] = await connection.query(
        `SELECT wt.*, d.department_name FROM workflow_tasks wt
         JOIN departments d ON wt.department_id = d.id
         WHERE wt.request_id = ? AND wt.parallel_group = ? AND wt.id != ?
           AND wt.task_status NOT IN ('completed', 'approved', 'cancelled')`,
        [request.id, task.parallel_group, task.id]
      );

      if (openSiblings.length > 0) {
        const siblingNames = openSiblings.map((s) => s.department_name).join(', ');
        await requestModel.updateRoutingState(connection, request.id, {
          current_status: 'In Progress',
          current_department_id: openSiblings[0].department_id,
          current_assigned_user_id: openSiblings[0].assigned_user_id || null,
        });
        await auditService.logAction(connection, {
          request_id: request.id,
          workflow_id: task.workflow_id,
          task_id: task.id,
          performed_by: actor.id,
          action_type: 'Parallel Step Completed',
          action_description: `${task.department_name} finished parallel check; waiting for remaining parallel step(s): ${siblingNames}.`,
          previous_status: prevReqStatus,
          new_status: 'In Progress',
        });

        return {
          requestNumber: request.request_number,
          waitingForParallel: siblingNames,
          nextDepartment: siblingNames,
          completed: false,
          poNumber: finalPo || null,
        };
      }
    }

    // Find next pending task(s) — if next task has a parallel_group, activate ALL tasks in that group simultaneously!
    const [pendingRows] = await connection.query(
      `SELECT wt.*, d.department_name, u.full_name AS assigned_user_name
       FROM workflow_tasks wt
       JOIN departments d ON wt.department_id = d.id
       LEFT JOIN users u ON wt.assigned_user_id = u.id
       WHERE wt.request_id = ? AND wt.task_status = 'pending'
       ORDER BY wt.task_order ASC`,
      [request.id]
    );

    if (pendingRows.length > 0) {
      const headNext = pendingRows[0];
      const nextBatch = headNext.parallel_group
        ? pendingRows.filter((p) => p.parallel_group === headNext.parallel_group)
        : [headNext];

      await activateTasksAndNotify(connection, request, task, nextBatch, actor, isApproval);

      return {
        requestNumber: request.request_number,
        nextTaskTitle: nextBatch.map((t) => t.task_title).join(' + '),
        nextDepartment: nextBatch.map((t) => t.department_name).join(' & '),
        parallelActivated: nextBatch.length > 1,
        completed: false,
        poNumber: finalPo || null,
      };
    }

    // No pending steps left -> complete workflow!
    await requestModel.updateRoutingState(connection, request.id, {
      current_status: 'Completed',
      delay_reason: null,
      completed_at: now,
    });

    await workflowModel.updateProgress(connection, task.workflow_id, {
      workflow_status: 'completed',
      completed_at: now,
    });

    await auditService.logAction(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: actor.id,
      action_type: 'Workflow Completed',
      action_description: `All workflow stages completed for ${request.request_number}.`,
      previous_status: prevReqStatus,
      new_status: 'Completed',
      policy_reference: task.policy_reference,
    });

    await notificationService.sendNotification(connection, {
      recipient_id: request.requester_id,
      request_id: request.id,
      notification_title: `Request Completed: ${request.request_number}`,
      notification_message: `Your request "${request.request_title}" has completed all workflow stages.`,
      notification_type: 'Request Completed',
    });

    return {
      requestNumber: request.request_number,
      nextTaskTitle: null,
      nextDepartment: null,
      completed: true,
      poNumber: finalPo || null,
    };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.requestNumber });
  return result;
}

async function rejectWorkflowAtTask(taskId, actor, reason) {
  if (!reason || !reason.trim()) {
    throw new AppError('A rejection reason is required.', 400);
  }

  const result = await withTransaction(async (connection) => {
    const [taskRows] = await connection.query(
      `SELECT wt.*, d.department_name FROM workflow_tasks wt
       JOIN departments d ON wt.department_id = d.id
       WHERE wt.id = ? FOR UPDATE`,
      [taskId]
    );
    const task = taskRows[0];
    if (!task) throw new AppError('Workflow task not found.', 404);

    const request = await requestModel.findByIdOrNumber(task.request_id, connection);
    if (!request) throw new AppError('Parent request not found.', 404);

    if (!['waiting_approval', 'in_progress', 'delayed', 'escalated', 'pending'].includes(task.task_status)) {
      throw new AppError('Task has already been finalized.', 409);
    }

    if (!canActorManageTask(actor, task, request)) {
      throw new AppError('You are not authorised to reject this request.', 403);
    }

    const cleanReason = reason.trim();
    const prevStatus = request.current_status;
    const now = new Date();

    await taskModel.updateTask(connection, task.id, {
      task_status: 'rejected',
      task_comment: cleanReason,
      completed_by: actor.id,
      completed_at: now,
    });

    // Cancel all remaining open/pending/parallel sibling tasks
    await connection.query(
      `UPDATE workflow_tasks SET task_status = 'cancelled'
       WHERE request_id = ? AND id != ? AND task_status IN ('pending', 'in_progress', 'waiting_approval', 'delayed')`,
      [request.id, task.id]
    );

    await approvalModel.upsertDecision(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      approver_id: actor.id,
      approval_status: 'rejected',
      rejection_reason: cleanReason,
    });

    await requestModel.updateRoutingState(connection, request.id, {
      current_status: 'Rejected',
      rejection_reason: cleanReason,
      delay_reason: null,
      completed_at: now,
    });

    await workflowModel.updateProgress(connection, task.workflow_id, {
      workflow_status: 'rejected',
      completed_at: now,
    });

    await auditService.logAction(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: actor.id,
      action_type: 'Approval Rejected',
      action_description: `Rejected by ${actor.full_name} (${task.department_name}): "${cleanReason}". Subsequent tasks cancelled.`,
      previous_status: prevStatus,
      new_status: 'Rejected',
      policy_reference: task.policy_reference,
    });

    await notificationService.sendNotification(connection, {
      recipient_id: request.requester_id,
      request_id: request.id,
      notification_title: `Request Rejected: ${request.request_number}`,
      notification_message: `${actor.full_name} (${task.department_name}) rejected "${request.request_title}": ${cleanReason}`,
      notification_type: 'Request Rejected',
    });

    return { requestNumber: request.request_number };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.requestNumber });
  return result;
}

async function requestClarificationAtTask(taskId, actor, question) {
  if (!question || !question.trim()) {
    throw new AppError('Please specify what clarification is required.', 400);
  }

  const result = await withTransaction(async (connection) => {
    const [taskRows] = await connection.query(
      `SELECT wt.*, d.department_name FROM workflow_tasks wt
       JOIN departments d ON wt.department_id = d.id
       WHERE wt.id = ? FOR UPDATE`,
      [taskId]
    );
    const task = taskRows[0];
    if (!task) throw new AppError('Task not found.', 404);

    const request = await requestModel.findByIdOrNumber(task.request_id, connection);
    if (!canActorManageTask(actor, task, request)) {
      throw new AppError('You are not authorised to request clarification on this task.', 403);
    }

    const msg = `Clarification requested by ${actor.full_name}: ${question.trim()}`;
    await taskModel.updateTask(connection, task.id, {
      task_status: 'clarification_requested',
      task_comment: msg,
    });

    await approvalModel.upsertDecision(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      approver_id: actor.id,
      approval_status: 'clarification_requested',
      approval_comment: question.trim(),
    });

    await requestModel.updateRoutingState(connection, request.id, {
      current_status: 'Clarification Requested',
    });

    await auditService.logAction(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: actor.id,
      action_type: 'Clarification Requested',
      action_description: msg,
      previous_status: request.current_status,
      new_status: 'Clarification Requested',
      policy_reference: task.policy_reference,
    });

    await notificationService.sendNotification(connection, {
      recipient_id: request.requester_id,
      request_id: request.id,
      notification_title: `Clarification Needed: ${request.request_number}`,
      notification_message: `${actor.full_name} (${task.department_name}) asked: "${question.trim()}"`,
      notification_type: 'Clarification Requested',
    });

    return { requestNumber: request.request_number };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.requestNumber });
  return result;
}

async function submitClarificationResponse(requestIdOrNumber, actor, responseText) {
  if (!responseText || !responseText.trim()) {
    throw new AppError('Clarification response cannot be empty.', 400);
  }

  const result = await withTransaction(async (connection) => {
    const request = await requestModel.findByIdOrNumber(requestIdOrNumber, connection);
    if (!request) throw new AppError('Request not found.', 404);
    if (request.requester_id !== actor.id && !['super_admin', 'company_admin'].includes(actor.role_name)) {
      throw new AppError('Only the requester can reply to clarification.', 403);
    }

    const [taskRows] = await connection.query(
      `SELECT * FROM workflow_tasks WHERE request_id = ? AND task_status = 'clarification_requested' LIMIT 1 FOR UPDATE`,
      [request.id]
    );
    const task = taskRows[0];
    if (!task) throw new AppError('No task is currently awaiting clarification.', 400);

    const resumedTaskStatus = task.approval_required ? 'waiting_approval' : 'in_progress';
    const resumedReqStatus = task.approval_required ? 'Pending Approval' : 'In Progress';
    const nextComment = `${task.task_comment ? `${task.task_comment} | ` : ''}Employee reply: ${responseText.trim()}`;

    await taskModel.updateTask(connection, task.id, {
      task_status: resumedTaskStatus,
      task_comment: nextComment,
    });

    await requestModel.updateRoutingState(connection, request.id, {
      current_status: resumedReqStatus,
    });

    await auditService.logAction(connection, {
      request_id: request.id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: actor.id,
      action_type: 'Clarification Provided',
      action_description: `${actor.full_name} replied: "${responseText.trim()}". Workflow resumed.`,
      previous_status: 'Clarification Requested',
      new_status: resumedReqStatus,
    });

    if (task.assigned_user_id) {
      await notificationService.sendNotification(connection, {
        recipient_id: task.assigned_user_id,
        request_id: request.id,
        notification_title: `Clarification Received: ${request.request_number}`,
        notification_message: `${actor.full_name} responded: "${responseText.trim()}". Task is ready for your review.`,
        notification_type: 'Approval Required',
      });
    }

    return { requestNumber: request.request_number };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.requestNumber });
  return result;
}

module.exports = {
  addHoursDate,
  resolveDepartmentAndAssignee,
  buildWorkflowSteps,
  canActorManageTask,
  claimTask,
  advanceWorkflowAtTask,
  rejectWorkflowAtTask,
  requestClarificationAtTask,
  submitClarificationResponse,
};
