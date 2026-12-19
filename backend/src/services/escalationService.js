const { pool, withTransaction } = require('../config/database');
const requestModel = require('../models/requestModel');
const taskModel = require('../models/taskModel');
const auditService = require('./auditService');
const notificationService = require('./notificationService');
const slaWatchdogService = require('./slaWatchdogService');
const { AppError } = require('../middleware/errorHandler');

async function scanAndDetectBottlenecks() {
  // Run deterministic SLA watchdog cycle first so live breaches are up to date
  await slaWatchdogService.runSlaWatchdogCycle();

  const [delayedTasks] = await pool.query(
    `SELECT wt.*, d.department_name, u.full_name AS assigned_user_name,
            r.request_number, r.request_title,
            GREATEST(1, TIMESTAMPDIFF(HOUR, COALESCE(wt.due_at, wt.created_at), NOW())) AS delay_hours
     FROM workflow_tasks wt
     JOIN departments d ON wt.department_id = d.id
     JOIN requests r ON wt.request_id = r.id
     LEFT JOIN users u ON wt.assigned_user_id = u.id
     WHERE wt.task_status IN ('delayed', 'escalated')
        OR (wt.task_status IN ('waiting_approval', 'in_progress') AND wt.due_at < NOW())`
  );

  const grouped = {};
  for (const t of delayedTasks) {
    if (!grouped[t.department_name]) {
      grouped[t.department_name] = {
        department: t.department_name,
        delayedCount: 0,
        totalDelayHours: 0,
        delayedRequests: [],
      };
    }
    grouped[t.department_name].delayedCount += 1;
    grouped[t.department_name].totalDelayHours += Number(t.delay_hours || 6);
    grouped[t.department_name].delayedRequests.push({
      requestId: t.request_number,
      requestTitle: t.request_title,
      taskTitle: t.task_title,
      assignedUserName: t.assigned_user_name || `${t.department_name} Queue`,
      delayHours: Number(t.delay_hours || 6),
      status: t.task_status,
    });
  }

  return Object.values(grouped).map((b) => {
    const avgDelayHours = Math.round(b.totalDelayHours / Math.max(1, b.delayedCount));
    let suggestion = `Watchdog active: reminders at 4h/12h, backup reassign at 24h, management escalation at 48h.`;
    if (b.department === 'Finance') {
      suggestion = 'Auto-reminders fire at 4h & 12h; backup Finance delegate assigned at 24h and escalated at 48h.';
    } else if (b.department === 'Management') {
      suggestion = 'Enable CFO/VP backup delegate routing when Senior Management is Out-of-Office.';
    } else if (b.department === 'Procurement') {
      suggestion = 'Tasks open in Procurement Department Queue so any Procurement Specialist can claim immediately.';
    }
    return {
      ...b,
      avgDelayHours,
      suggestion,
    };
  });
}

async function escalateRequest(requestIdOrNumber, actor, reason = 'Manual SLA escalation triggered') {
  const result = await withTransaction(async (connection) => {
    const request = await requestModel.findByIdOrNumber(requestIdOrNumber, connection);
    if (!request) throw new AppError('Request not found.', 404);

    const [mgmtUsers] = await connection.query(
      `SELECT u.id, u.full_name, u.department_id FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE r.role_name = 'management' AND u.account_status = 'active' LIMIT 1`
    );
    const mgmtUser = mgmtUsers[0];

    const [activeTasks] = await connection.query(
      `SELECT * FROM workflow_tasks WHERE request_id = ? AND task_status IN ('waiting_approval', 'in_progress', 'delayed') ORDER BY task_order ASC LIMIT 1`,
      [request.id]
    );
    const activeTask = activeTasks[0];
    if (activeTask) {
      await taskModel.updateTask(connection, activeTask.id, {
        task_status: 'escalated',
        reminder_level: 4,
        escalated_at: new Date(),
        ...(mgmtUser ? { assigned_user_id: mgmtUser.id, assignment_mode: 'assigned' } : {}),
        task_comment: `${activeTask.task_comment ? `${activeTask.task_comment} | ` : ''}Escalated by ${actor.full_name}: ${reason}`,
      });
    }

    await requestModel.updateRoutingState(connection, request.id, {
      current_status: 'Escalated',
      ...(mgmtUser ? { current_department_id: mgmtUser.department_id, current_assigned_user_id: mgmtUser.id } : {}),
      delay_reason: reason,
    });

    await auditService.logAction(connection, {
      request_id: request.id,
      workflow_id: request.current_workflow_id,
      task_id: activeTask?.id,
      performed_by: actor.id,
      action_type: 'Request Escalated',
      action_description: `Escalated ${request.request_number} to Senior Management (${mgmtUser?.full_name || 'Management'}): ${reason}`,
      previous_status: request.current_status,
      new_status: 'Escalated',
      policy_reference: 'POL-005',
    });

    if (mgmtUser) {
      await notificationService.sendNotification(connection, {
        recipient_id: mgmtUser.id,
        request_id: request.id,
        notification_title: `Escalation Triggered: ${request.request_number}`,
        notification_message: `${request.request_number} (${request.request_title}) escalated: ${reason}`,
        notification_type: 'Escalation Triggered',
      });
    }

    return { requestNumber: request.request_number };
  });

  notificationService.emitWorkflowUpdate({ requestNumber: result.requestNumber });
  return result;
}

async function getDepartmentPerformance() {
  const [rows] = await pool.query(
    `SELECT d.id, d.department_name, d.sla_hours,
            COUNT(wt.id) AS total_tasks,
            SUM(CASE WHEN wt.task_status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
            SUM(CASE WHEN wt.task_status IN ('waiting_approval', 'in_progress', 'delayed', 'escalated') THEN 1 ELSE 0 END) AS active_tasks,
            SUM(CASE WHEN wt.task_status IN ('delayed', 'escalated') THEN 1 ELSE 0 END) AS delayed_tasks,
            COALESCE(ROUND(AVG(CASE WHEN wt.completed_at IS NOT NULL THEN TIMESTAMPDIFF(HOUR, COALESCE(wt.started_at, wt.created_at), wt.completed_at) END), 1), d.sla_hours) AS avg_approval_hours
     FROM departments d
     LEFT JOIN workflow_tasks wt ON d.id = wt.department_id
     GROUP BY d.id, d.department_name, d.sla_hours
     ORDER BY d.id ASC`
  );
  return rows;
}

async function getRequestStatistics() {
  const [summaryRows] = await pool.query(
    `SELECT
       COUNT(*) AS total_requests,
       SUM(CASE WHEN current_status = 'Completed' THEN 1 ELSE 0 END) AS completed_requests,
       SUM(CASE WHEN current_status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_requests,
       SUM(CASE WHEN current_status IN ('Delayed', 'Escalated') THEN 1 ELSE 0 END) AS delayed_requests,
       SUM(CASE WHEN current_status NOT IN ('Completed', 'Rejected') THEN 1 ELSE 0 END) AS pending_requests,
       COALESCE(ROUND(AVG(CASE WHEN completed_at IS NOT NULL THEN TIMESTAMPDIFF(HOUR, submitted_at, completed_at) END), 1), 18) AS avg_processing_hours
     FROM requests`
  );

  const [categoryRows] = await pool.query(
    `SELECT request_category AS category, COUNT(*) AS count
     FROM requests
     GROUP BY request_category
     ORDER BY count DESC`
  );

  const [trendRows] = await pool.query(
    `SELECT DATE_FORMAT(submitted_at, '%m-%d') AS date,
            COUNT(*) AS submitted,
            SUM(CASE WHEN current_status = 'Completed' THEN 1 ELSE 0 END) AS completed,
            SUM(CASE WHEN current_status NOT IN ('Completed', 'Rejected') THEN 1 ELSE 0 END) AS pending
     FROM requests
     GROUP BY DATE_FORMAT(submitted_at, '%m-%d')
     ORDER BY date ASC`
  );

  return {
    summary: summaryRows[0],
    byCategory: categoryRows,
    trends: trendRows,
  };
}

async function getHistoricalBottlenecks() {
  const [byDept] = await pool.query(
    `SELECT department_name,
            COUNT(*) AS step_count,
            COUNT(DISTINCT case_id) AS case_count,
            ROUND(AVG(TIMESTAMPDIFF(MINUTE, became_ready_at, work_started_at)) / 60, 1) AS avg_wait_hours,
            ROUND(AVG(TIMESTAMPDIFF(MINUTE, work_started_at, completed_at)) / 60, 1) AS avg_work_hours,
            ROUND(MAX(TIMESTAMPDIFF(MINUTE, became_ready_at, work_started_at)) / 60, 1) AS max_wait_hours
     FROM historical_cases
     GROUP BY department_name
     ORDER BY avg_wait_hours DESC`
  );

  const [totals] = await pool.query(
    `SELECT COUNT(DISTINCT case_id) AS total_cases, COUNT(*) AS total_steps FROM historical_cases`
  );

  return {
    totalCases: Number(totals[0]?.total_cases || 0),
    totalSteps: Number(totals[0]?.total_steps || 0),
    byDepartment: byDept,
  };
}

module.exports = {
  scanAndDetectBottlenecks,
  escalateRequest,
  getDepartmentPerformance,
  getRequestStatistics,
  getHistoricalBottlenecks,
};
