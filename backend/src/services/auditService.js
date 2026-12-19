const { pool } = require('../config/database');

async function logAction(connection, entry) {
  const conn = connection || pool;
  await conn.query(
    `INSERT INTO execution_logs (
      request_id, workflow_id, task_id, performed_by, action_type,
      action_description, previous_status, new_status, policy_reference
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.request_id || null,
      entry.workflow_id || null,
      entry.task_id || null,
      entry.performed_by || null,
      entry.action_type,
      entry.action_description,
      entry.previous_status || null,
      entry.new_status || null,
      entry.policy_reference || null,
    ]
  );
}

async function getLogsForRequest(requestId) {
  const [rows] = await pool.query(
    `SELECT el.*, r.request_number, u.full_name AS actor_name, d.department_name AS actor_department
     FROM execution_logs el
     LEFT JOIN requests r ON el.request_id = r.id
     LEFT JOIN users u ON el.performed_by = u.id
     LEFT JOIN departments d ON u.department_id = d.id
     WHERE el.request_id = ?
     ORDER BY el.created_at DESC, el.id DESC`,
    [requestId]
  );
  return rows;
}

async function getAllLogs(limit = 150) {
  const [rows] = await pool.query(
    `SELECT el.*, r.request_number, u.full_name AS actor_name, d.department_name AS actor_department
     FROM execution_logs el
     LEFT JOIN requests r ON el.request_id = r.id
     LEFT JOIN users u ON el.performed_by = u.id
     LEFT JOIN departments d ON u.department_id = d.id
     ORDER BY el.created_at DESC, el.id DESC
     LIMIT ?`,
    [Number(limit)]
  );
  return rows;
}

module.exports = {
  logAction,
  getLogsForRequest,
  getAllLogs,
};
