const { pool } = require('../config/database');

async function create(connection, data) {
  const [result] = await connection.query(
    `INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status)
     VALUES (?, ?, ?, ?, ?)`,
    [
      data.request_id,
      data.workflow_id,
      data.task_id,
      data.approver_id,
      data.approval_status || 'pending',
    ]
  );
  return result.insertId;
}

async function findPendingForUser(user) {
  const isAdmin = ['super_admin', 'company_admin'].includes(user.role_name);
  const clauses = [
    "wt.task_status IN ('waiting_approval', 'in_progress', 'delayed', 'escalated')",
    'wt.approval_required = 1',
  ];
  const params = [];

  if (!isAdmin) {
    clauses.push('(wt.assigned_user_id = ? OR (wt.department_id = ? AND r.requester_id != ?))');
    params.push(user.id, user.department_id, user.id);
  }

  const [rows] = await pool.query(
    `SELECT a.id AS approval_id, a.approval_status, a.approval_comment, a.rejection_reason, a.decided_at,
            wt.*, d.department_name, u.full_name AS assigned_user_name,
            r.request_number, r.request_title, r.request_category, r.requested_amount,
            r.business_justification, r.ai_analysis_json, r.requester_id,
            reqU.full_name AS requester_name, reqD.department_name AS requester_department
     FROM workflow_tasks wt
     LEFT JOIN approvals a ON a.task_id = wt.id
     JOIN departments d ON wt.department_id = d.id
     JOIN requests r ON wt.request_id = r.id
     JOIN users reqU ON r.requester_id = reqU.id
     JOIN departments reqD ON reqU.department_id = reqD.id
     LEFT JOIN users u ON wt.assigned_user_id = u.id
     WHERE ${clauses.join(' AND ')}
     ORDER BY wt.created_at DESC`,
    params
  );
  return rows;
}

async function findHistory(user) {
  const isAdmin = ['super_admin', 'company_admin', 'management'].includes(user.role_name);
  const where = isAdmin ? '' : 'WHERE a.approver_id = ?';
  const params = isAdmin ? [] : [user.id];

  const [rows] = await pool.query(
    `SELECT a.*, r.request_number, r.request_title, r.requested_amount,
            u.full_name AS approver_name, wt.task_title, d.department_name
     FROM approvals a
     JOIN requests r ON a.request_id = r.id
     JOIN users u ON a.approver_id = u.id
     JOIN workflow_tasks wt ON a.task_id = wt.id
     JOIN departments d ON wt.department_id = d.id
     ${where}
     ORDER BY COALESCE(a.decided_at, a.created_at) DESC`,
    params
  );
  return rows;
}

async function upsertDecision(connection, { request_id, workflow_id, task_id, approver_id, approval_status, approval_comment, rejection_reason }) {
  await connection.query(
    `INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status, approval_comment, rejection_reason, decided_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       approver_id = VALUES(approver_id),
       approval_status = VALUES(approval_status),
       approval_comment = VALUES(approval_comment),
       rejection_reason = VALUES(rejection_reason),
       decided_at = NOW()`,
    [request_id, workflow_id, task_id, approver_id, approval_status, approval_comment || null, rejection_reason || null]
  );
}

module.exports = {
  create,
  findPendingForUser,
  findHistory,
  upsertDecision,
};
