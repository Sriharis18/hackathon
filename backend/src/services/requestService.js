const { withTransaction } = require('../config/database');
const requestModel = require('../models/requestModel');
const workflowModel = require('../models/workflowModel');
const taskModel = require('../models/taskModel');
const approvalModel = require('../models/approvalModel');
const workflowEngine = require('./workflowEngine');
const auditService = require('./auditService');
const notificationService = require('./notificationService');
const { generateRequestNumber } = require('../utils/generateRequestId');

async function createAndRouteRequest(payload, requester) {
  const result = await withTransaction(async (connection) => {
    const requestNumber = await generateRequestNumber(connection);

    const { steps, policyEval } = await workflowEngine.buildWorkflowSteps(
      connection,
      {
        request_title: payload.title,
        request_description: payload.description,
        request_category: payload.category,
        requested_amount: Number(payload.amount || 0),
        quotes_count: Number(payload.quotesCount || 0),
        vendor_name: payload.vendor || '',
      },
      requester
    );

    const aiAnalysis = {
      intent: payload.intent || `${payload.category} Workflow Execution`,
      entities: payload.entities || [
        payload.category,
        ...(Number(payload.amount || 0) > 0 ? [`₹${Number(payload.amount).toLocaleString('en-IN')}`] : []),
      ],
      riskLevel: policyEval.riskLevel,
      extractedDepartment: policyEval.requiredDepartments.join(' / '),
      policyDecisions: policyEval.policyDecisions,
    };

    const requestId = await requestModel.create(connection, {
      request_number: requestNumber,
      requester_id: requester.id,
      request_title: payload.title.trim(),
      request_description: payload.description.trim(),
      request_category: payload.category,
      requested_amount: Number(payload.amount || 0),
      quantity: Number(payload.quantity || 1),
      required_date: payload.requiredDate || null,
      vendor_name: payload.vendor || null,
      business_justification: payload.businessJustification.trim(),
      priority: payload.priority || 'Medium',
      raw_prompt: payload.rawPrompt || null,
      ai_analysis_json: aiAnalysis,
      current_status: 'Submitted',
    });

    if (payload.supportingDoc && payload.supportingDoc !== 'No attachment') {
      await connection.query(
        `INSERT INTO request_attachments (request_id, uploaded_by, file_name, file_path, file_type)
         VALUES (?, ?, ?, ?, ?)`,
        [requestId, requester.id, payload.supportingDoc, `/uploads/${requestNumber}/${payload.supportingDoc}`, 'application/octet-stream']
      );
    }

    const workflowId = await workflowModel.create(connection, {
      request_id: requestId,
      workflow_name: `${payload.category} Hybrid Workflow`,
      workflow_status: 'active',
      current_step: 1,
      total_steps: steps.length,
    });

    const now = new Date();
    const firstParallelGroup = steps[0]?.parallelGroup || null;
    const activeFirstTasks = [];
    const oooNotes = [];

    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      const resolved = await workflowEngine.resolveDepartmentAndAssignee(
        connection,
        step.departmentName,
        requester,
        { approvalRequired: step.approvalRequired }
      );
      const isInitialActive = i === 0 || (firstParallelGroup && step.parallelGroup === firstParallelGroup);
      const taskStatus = isInitialActive
        ? step.approvalRequired
          ? 'waiting_approval'
          : 'in_progress'
        : 'pending';

      const taskId = await taskModel.createTask(connection, {
        workflow_id: workflowId,
        request_id: requestId,
        department_id: resolved.departmentId,
        assigned_user_id: resolved.assigneeId,
        assignment_mode: resolved.assignmentMode || 'assigned',
        parallel_group: step.parallelGroup || null,
        task_title: step.title,
        task_description: step.description,
        task_order: i + 1,
        task_status: taskStatus,
        approval_required: step.approvalRequired,
        policy_reference: step.policyRef,
        priority: payload.priority || 'Medium',
        due_at: workflowEngine.addHoursDate(now, step.slaHours || 24),
        started_at: isInitialActive ? now : null,
      });

      if (resolved.reroutedFrom) {
        oooNotes.push({
          taskId,
          from: resolved.reroutedFrom,
          to: resolved.assigneeName,
          stepTitle: step.title,
        });
      }

      if (step.approvalRequired && isInitialActive && resolved.assigneeId) {
        await approvalModel.create(connection, {
          request_id: requestId,
          workflow_id: workflowId,
          task_id: taskId,
          approver_id: resolved.assigneeId,
          approval_status: 'pending',
        });
      }

      if (isInitialActive) {
        activeFirstTasks.push({
          taskId,
          departmentId: resolved.departmentId,
          departmentLabel: resolved.departmentLabel,
          assigneeId: resolved.assigneeId,
          assigneeName: resolved.assigneeName,
          approvalRequired: step.approvalRequired,
          title: step.title,
        });
      }
    }

    const firstTaskInfo = activeFirstTasks[0];
    const initialReqStatus = activeFirstTasks.some((t) => t.approvalRequired) ? 'Pending Approval' : 'In Progress';
    await requestModel.updateRoutingState(connection, requestId, {
      current_status: initialReqStatus,
      current_department_id: firstTaskInfo?.departmentId || requester.department_id,
      current_assigned_user_id: firstTaskInfo?.assigneeId || null,
      current_workflow_id: workflowId,
    });

    await auditService.logAction(connection, {
      request_id: requestId,
      workflow_id: workflowId,
      performed_by: requester.id,
      action_type: 'Request Submitted',
      action_description: `${requester.full_name} submitted ${payload.category}: "${payload.title}" (₹${Number(payload.amount || 0).toLocaleString('en-IN')}).`,
      previous_status: null,
      new_status: 'Submitted',
    });

    await auditService.logAction(connection, {
      request_id: requestId,
      workflow_id: workflowId,
      performed_by: null,
      action_type: 'Policy Checked',
      action_description: `Evaluated ${policyEval.policyDecisions.length} policy rules; generated ${steps.length}-step hybrid workflow.`,
      previous_status: 'Submitted',
      new_status: initialReqStatus,
      policy_reference: policyEval.policyDecisions.map((d) => d.policyId).join(', '),
    });

    await auditService.logAction(connection, {
      request_id: requestId,
      workflow_id: workflowId,
      task_id: firstTaskInfo?.taskId,
      performed_by: null,
      action_type: 'Workflow Generated',
      action_description: `Assigned Step 1 (${firstTaskInfo?.title}) to ${firstTaskInfo?.assigneeName}.`,
      previous_status: 'Submitted',
      new_status: initialReqStatus,
    });

    for (const ooo of oooNotes) {
      await auditService.logAction(connection, {
        request_id: requestId,
        workflow_id: workflowId,
        task_id: ooo.taskId,
        performed_by: null,
        action_type: 'Auto-Routed to Backup (OOO)',
        action_description: `${ooo.from} is Out-of-Office; automatically routed "${ooo.stepTitle}" to backup delegate ${ooo.to}.`,
        policy_reference: 'POL-005',
      });
    }

    for (const first of activeFirstTasks) {
      if (first.assigneeId) {
        await notificationService.sendNotification(connection, {
          recipient_id: first.assigneeId,
          request_id: requestId,
          notification_title: first.approvalRequired
            ? `Approval Required: ${requestNumber}`
            : `New Task Assigned: ${requestNumber}`,
          notification_message: `${requester.full_name} submitted "${payload.title}". Assigned to you (${first.departmentLabel}).`,
          notification_type: first.approvalRequired ? 'Approval Required' : 'New Request Assigned',
        });
      }
    }

    const createdRequest = await requestModel.findByIdOrNumber(requestId, connection);
    const createdTasks = await taskModel.findByRequestId(requestId, connection);

    return {
      request: createdRequest,
      tasks: createdTasks,
      policyEvaluation: policyEval,
    };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.request.request_number });
  return result;
}

module.exports = {
  createAndRouteRequest,
};
