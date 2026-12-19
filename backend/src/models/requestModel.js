const { pool } = require('../config/database');

async function findAll(filters = {}) {
  const clauses = [];
  const params = [];

  if (filters.requesterId) {
    clauses.push('r.requester_id = ?');
    params.push(filters.requesterId);
  }
  if (filters.status) {
    clauses.push('r.current_status = ?');
    params.push(filters.status);
  }
  if (filters.category) {
    clauses.push('r.request_category = ?');
    params.push(filters.category);
  }
  if (filters.departmentId) {
    clauses.push('(r.current_department_id = ? OR EXISTS (SELECT 1 FROM workflow_tasks wt WHERE wt.request_id = r.id AND wt.department_id = ?))');
    params.push(filters.departmentId, filters.departmentId);
  }
  if (filters.managerId) {
    clauses.push('(u.reporting_manager_id = ? OR EXISTS (SELECT 1 FROM workflow_tasks wt WHERE wt.request_id = r.id AND wt.assigned_user_id = ?))');
    params.push(filters.managerId, filters.managerId);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT r.*,
            u.full_name AS requester_name,
            u.email AS requester_email,
            ud.department_name AS requester_department,
            cd.department_name AS current_department_name,
            au.full_name AS current_assigned_user_name
     FROM requests r
     JOIN users u ON r.requester_id = u.id
     JOIN departments ud ON u.department_id = ud.id
     LEFT JOIN departments cd ON r.current_department_id = cd.id
     LEFT JOIN users au ON r.current_assigned_user_id = au.id
     ${where}
     ORDER BY r.submitted_at DESC, r.id DESC`,
    params
  );
  return rows;
}

async function findByIdOrNumber(idOrNumber, connection = pool) {
  const isNumeric = /^\d+$/.test(String(idOrNumber));
  const field = isNumeric ? 'r.id = ?' : 'r.request_number = ?';
  const [rows] = await connection.query(
    `SELECT r.*,
            u.full_name AS requester_name,
            u.email AS requester_email,
            u.reporting_manager_id AS requester_manager_id,
            ud.department_name AS requester_department,
            cd.department_name AS current_department_name,
            au.full_name AS current_assigned_user_name
     FROM requests r
     JOIN users u ON r.requester_id = u.id
     JOIN departments ud ON u.department_id = ud.id
     LEFT JOIN departments cd ON r.current_department_id = cd.id
     LEFT JOIN users au ON r.current_assigned_user_id = au.id
     WHERE ${field} LIMIT 1`,
    [idOrNumber]
  );
  return rows[0] || null;
}

async function create(connection, data) {
  const [result] = await connection.query(
    `INSERT INTO requests (
      request_number, requester_id, request_title, request_description, request_category,
      requested_amount, quantity, required_date, vendor_name, business_justification,
      priority, raw_prompt, ai_analysis_json, current_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.request_number,
      data.requester_id,
      data.request_title,
      data.request_description,
      data.request_category,
      data.requested_amount || 0,
      data.quantity || 1,
      data.required_date || null,
      data.vendor_name || null,
      data.business_justification,
      data.priority || 'Medium',
      data.raw_prompt || null,
      data.ai_analysis_json ? JSON.stringify(data.ai_analysis_json) : null,
      data.current_status || 'Submitted',
    ]
  );
  return result.insertId;
}

async function updateRoutingState(connection, requestId, updates) {
  const fields = [];
  const values = [];
  for (const key of [
    'current_status',
    'current_department_id',
    'current_assigned_user_id',
    'current_workflow_id',
    'rejection_reason',
    'delay_reason',
    'completed_at',
  ]) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(updates[key]);
    }
  }
  if (fields.length === 0) return;
  values.push(requestId);
  await connection.query(`UPDATE requests SET ${fields.join(', ')} WHERE id = ?`, values);
}

module.exports = {
  findAll,
  findByIdOrNumber,
  create,
  updateRoutingState,
};
