const { pool, withTransaction } = require('../config/database');
const requestModel = require('../models/requestModel');
const taskModel = require('../models/taskModel');
const workflowModel = require('../models/workflowModel');
const auditService = require('./auditService');
const notificationService = require('./notificationService');

const WATCHDOG_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const PASSIVE_COOLDOWN_MS = 60 * 1000; // Avoid re-scanning on every page refresh
let watchdogTimer = null;
let lastWatchdogRunAt = 0;
let lastWatchdogSummary = null;

async function getSlaThresholds() {
  const [rows] = await pool.query(
    `SELECT reminder_1_hours, reminder_2_hours, auto_reassign_hours, escalation_hours
     FROM policies
     WHERE condition_type = 'sla_breach' AND is_active = 1
     ORDER BY id ASC LIMIT 1`
  );
  const pol = rows[0];
  return {
    reminder1Hours: Number(pol?.reminder_1_hours || 4),
    reminder2Hours: Number(pol?.reminder_2_hours || 12),
    autoReassignHours: Number(pol?.auto_reassign_hours || 24),
    escalationHours: Number(pol?.escalation_hours || 48),
  };
}

/**
 * Automatic SLA Watchdog Cycle.
 * Executes independently of dashboard visits and guarantees idempotent
 * progression across 4h -> 12h -> 24h -> 48h via reminder_level + row locks.
 * Never auto-approves any task.
 */
async function runSlaWatchdogCycle({ force = false } = {}) {
  const nowMs = Date.now();
  if (!force && lastWatchdogSummary && nowMs - lastWatchdogRunAt < PASSIVE_COOLDOWN_MS) {
    return lastWatchdogSummary;
  }

  const thresholds = await getSlaThresholds();

  const [candidates] = await pool.query(
    `SELECT wt.id,
            TIMESTAMPDIFF(HOUR, COALESCE(wt.started_at, wt.created_at), NOW()) AS elapsed_hours
     FROM workflow_tasks wt
     WHERE wt.task_status IN ('waiting_approval', 'in_progress', 'delayed')
       AND wt.reminder_level < 4`
  );

  const summary = {
    scanned: candidates.length,
    reminders4h: 0,
    reminders12h: 0,
    reassigned24h: 0,
    escalated48h: 0,
  };

  for (const cand of candidates) {
    const elapsed = Number(cand.elapsed_hours || 0);
    if (elapsed < thresholds.reminder1Hours) continue;

    await withTransaction(async (connection) => {
      const [rows] = await connection.query(
        `SELECT wt.*, d.department_name, d.department_head_id, d.backup_head_id,
                u.full_name AS assigned_user_name, u.backup_delegate_id,
                r.request_number, r.request_title, r.current_status AS req_status
         FROM workflow_tasks wt
         JOIN departments d ON wt.department_id = d.id
         JOIN requests r ON wt.request_id = r.id
         LEFT JOIN users u ON wt.assigned_user_id = u.id
         WHERE wt.id = ? FOR UPDATE`,
        [cand.id]
      );
      const task = rows[0];
      if (!task || !['waiting_approval', 'in_progress', 'delayed'].includes(task.task_status)) {
        return;
      }

      // Tier 1: First reminder (default 4h)
      if (elapsed >= thresholds.reminder1Hours && task.reminder_level < 1) {
        await taskModel.updateTask(connection, task.id, { reminder_level: 1 });
        if (task.assigned_user_id) {
          await notificationService.sendNotification(connection, {
            recipient_id: task.assigned_user_id,
            request_id: task.request_id,
            notification_title: `SLA Reminder (${thresholds.reminder1Hours}h): ${task.request_number}`,
            notification_message: `"${task.task_title}" has been awaiting action for ${elapsed} hours.`,
            notification_type: 'SLA Reminder',
          });
        }
        await auditService.logAction(connection, {
          request_id: task.request_id,
          workflow_id: task.workflow_id,
          task_id: task.id,
          performed_by: null,
          action_type: `SLA Reminder (${thresholds.reminder1Hours}h)`,
          action_description: `Sent first SLA reminder for "${task.task_title}" (${elapsed}h elapsed).`,
          policy_reference: 'POL-005',
        });
        summary.reminders4h += 1;
        task.reminder_level = 1;
      }

      // Tier 2: Second reminder (default 12h)
      if (elapsed >= thresholds.reminder2Hours && task.reminder_level < 2) {
        await taskModel.updateTask(connection, task.id, { reminder_level: 2 });
        if (task.assigned_user_id) {
          await notificationService.sendNotification(connection, {
            recipient_id: task.assigned_user_id,
            request_id: task.request_id,
            notification_title: `Urgent SLA Reminder (${thresholds.reminder2Hours}h): ${task.request_number}`,
            notification_message: `"${task.task_title}" has been pending for ${elapsed} hours. Backup reassignment triggers at ${thresholds.autoReassignHours}h.`,
            notification_type: 'SLA Reminder',
          });
        }
        await auditService.logAction(connection, {
          request_id: task.request_id,
          workflow_id: task.workflow_id,
          task_id: task.id,
          performed_by: null,
          action_type: `SLA Reminder (${thresholds.reminder2Hours}h)`,
          action_description: `Sent second urgent SLA reminder for "${task.task_title}" (${elapsed}h elapsed).`,
          policy_reference: 'POL-005',
        });
        summary.reminders12h += 1;
        task.reminder_level = 2;
      }

      // Tier 3: Mark Delayed & Auto-Reassign to Backup Delegate (default 24h)
      if (elapsed >= thresholds.autoReassignHours && task.reminder_level < 3) {
        const backupId = task.backup_delegate_id || task.backup_head_id || null;
        let backupUser = null;
        if (backupId && backupId !== task.assigned_user_id) {
          const [bRows] = await connection.query(
            "SELECT id, full_name FROM users WHERE id = ? AND account_status = 'active' LIMIT 1",
            [backupId]
          );
          backupUser = bRows[0] || null;
        }

        const updates = {
          task_status: 'delayed',
          reminder_level: 3,
        };
        if (backupUser) {
          updates.assigned_user_id = backupUser.id;
          updates.assignment_mode = 'assigned';
          updates.reassigned_at = new Date();
        }
        await taskModel.updateTask(connection, task.id, updates);

        if (backupUser && task.approval_required) {
          await connection.query(
            'UPDATE approvals SET approver_id = ? WHERE task_id = ? AND approval_status = \'pending\'',
            [backupUser.id, task.id]
          );
        }

        const delayMsg = backupUser
          ? `Task "${task.task_title}" exceeded ${thresholds.autoReassignHours}h SLA and was automatically reassigned to backup approver ${backupUser.full_name}.`
          : `Task "${task.task_title}" exceeded ${thresholds.autoReassignHours}h SLA and was flagged Delayed.`;

        await requestModel.updateRoutingState(connection, task.request_id, {
          current_status: 'Delayed',
          ...(backupUser ? { current_assigned_user_id: backupUser.id } : {}),
          delay_reason: delayMsg,
        });

        if (task.department_head_id) {
          await notificationService.sendNotification(connection, {
            recipient_id: task.department_head_id,
            request_id: task.request_id,
            notification_title: `SLA Breach (${thresholds.autoReassignHours}h): ${task.request_number}`,
            notification_message: delayMsg,
            notification_type: 'Request Delayed',
          });
        }
        if (backupUser) {
          await notificationService.sendNotification(connection, {
            recipient_id: backupUser.id,
            request_id: task.request_id,
            notification_title: `Backup Approval Reassigned: ${task.request_number}`,
            notification_message: `You have been assigned "${task.task_title}" as backup approver after ${thresholds.autoReassignHours}h SLA breach.`,
            notification_type: 'Approval Required',
          });
        }

        await auditService.logAction(connection, {
          request_id: task.request_id,
          workflow_id: task.workflow_id,
          task_id: task.id,
          performed_by: null,
          action_type: backupUser ? 'SLA Auto-Reassigned (24h)' : 'SLA Delay Detected (24h)',
          action_description: delayMsg,
          previous_status: task.req_status,
          new_status: 'Delayed',
          policy_reference: 'POL-005',
        });

        summary.reassigned24h += 1;
        task.reminder_level = 3;
      }

      // Tier 4: Auto-Escalate to Senior Management (default 48h)
      if (elapsed >= thresholds.escalationHours && task.reminder_level < 4) {
        const [mgmtRows] = await connection.query(
          `SELECT u.id, u.full_name, u.department_id
           FROM users u JOIN roles r ON u.role_id = r.id
           WHERE r.role_name = 'management' AND u.account_status = 'active'
           ORDER BY u.id ASC LIMIT 1`
        );
        const mgmt = mgmtRows[0] || null;

        await taskModel.updateTask(connection, task.id, {
          task_status: 'escalated',
          reminder_level: 4,
          escalated_at: new Date(),
          ...(mgmt ? { assigned_user_id: mgmt.id, assignment_mode: 'assigned' } : {}),
        });

        if (mgmt && task.approval_required) {
          await connection.query(
            'UPDATE approvals SET approver_id = ? WHERE task_id = ? AND approval_status = \'pending\'',
            [mgmt.id, task.id]
          );
        }

        const escMsg = `Task "${task.task_title}" exceeded ${thresholds.escalationHours}h SLA and was automatically escalated to Senior Management (${mgmt?.full_name || 'Management'}).`;
        await requestModel.updateRoutingState(connection, task.request_id, {
          current_status: 'Escalated',
          ...(mgmt ? { current_department_id: mgmt.department_id, current_assigned_user_id: mgmt.id } : {}),
          delay_reason: escMsg,
        });

        await workflowModel.updateProgress(connection, task.workflow_id, {
          workflow_status: 'escalated',
        });

        if (mgmt) {
          await notificationService.sendNotification(connection, {
            recipient_id: mgmt.id,
            request_id: task.request_id,
            notification_title: `Auto-Escalation (${thresholds.escalationHours}h): ${task.request_number}`,
            notification_message: escMsg,
            notification_type: 'Escalation Triggered',
          });
        }

        await auditService.logAction(connection, {
          request_id: task.request_id,
          workflow_id: task.workflow_id,
          task_id: task.id,
          performed_by: null,
          action_type: 'SLA Auto-Escalated (48h)',
          action_description: escMsg,
          previous_status: 'Delayed',
          new_status: 'Escalated',
          policy_reference: 'POL-005',
        });

        summary.escalated48h += 1;
      }
    });
  }

  if (summary.reminders4h + summary.reminders12h + summary.reassigned24h + summary.escalated48h > 0) {
    notificationService.emitWorkflowUpdate({ watchdogCycle: true });
  }

  lastWatchdogRunAt = Date.now();
  lastWatchdogSummary = { thresholds, ...summary };
  return lastWatchdogSummary;
}

function startWatchdogScheduler() {
  if (watchdogTimer) return;
  watchdogTimer = setInterval(() => {
    runSlaWatchdogCycle().catch((err) => {
      console.error('[SLA Watchdog Error]', err.message);
    });
  }, WATCHDOG_INTERVAL_MS);
  if (typeof watchdogTimer.unref === 'function') {
    watchdogTimer.unref();
  }
  console.log('[SLA Watchdog] Background job scheduled every 15 minutes.');
}

module.exports = {
  getSlaThresholds,
  runSlaWatchdogCycle,
  startWatchdogScheduler,
};
