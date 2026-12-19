const { pool } = require('../config/database');

async function createTask(connection, data) {
  const [result] = await connection.query(
    `INSERT INTO workflow_tasks (
      workflow_id, request_id, department_id, assigned_user_id, assignment_mode, parallel_group,
      task_title, task_description, task_order, task_status, approval_required, policy_reference,
      priority, due_at, started_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.workflow_id,
      data.request_id,
      data.department_id,
      data.assigned_user_id || null,
      data.assignment_mode || 'assigned',
      data.parallel_group || null,
      data.task_title,
      data.task_description || '',
      data.task_order,
      data.task_status || 'pending',
      data.approval_required ? 1 : 0,
      data.policy_reference || null,
      data.priority || 'Medium',
      data.due_at || null,
      data.started_at || null,
    ]
  );
  return result.insertId;
}

async function findByRequestId(requestId, connection = pool) {
  const [rows] = await connection.query(
    `SELECT wt.*, d.department_name,
            u.full_name AS assigned_user_name, u.email AS assigned_user_email,
            cu.full_name AS claimed_by_name,
            compu.full_name AS completed_by_name
     FROM workflow_tasks wt
     JOIN departments d ON wt.department_id = d.id
     LEFT JOIN users u ON wt.assigned_user_id = u.id
     LEFT JOIN users cu ON wt.claimed_by = cu.id
     LEFT JOIN users compu ON wt.completed_by = compu.id
     WHERE wt.request_id = ?
     ORDER BY wt.task_order ASC`,
    [requestId]
  );
  return rows;
}

async function findAll(filters = {}) {
  const clauses = [];
  const params = [];
  if (filters.departmentId) {
    clauses.push('wt.department_id = ?');
    params.push(filters.departmentId);
  }
  if (filters.assignedOrDept) {
    clauses.push('(wt.assigned_user_id = ? OR (wt.department_id = ? AND wt.assignment_mode = \'department_queue\'))');
    params.push(filters.assignedOrDept.userId, filters.assignedOrDept.departmentId);
  } else if (filters.assignedUserId) {
    clauses.push('wt.assigned_user_id = ?');
    params.push(filters.assignedUserId);
  }
  if (filters.statusList && filters.statusList.length > 0) {
    clauses.push(`wt.task_status IN (${filters.statusList.map(() => '?').join(',')})`);
    params.push(...filters.statusList);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await pool.query(
    `SELECT wt.*, d.department_name,
            u.full_name AS assigned_user_name,
            cu.full_name AS claimed_by_name,
            compu.full_name AS completed_by_name,
            r.request_number, r.request_title, r.request_category, r.requested_amount,
            r.business_justification, r.vendor_name, r.requester_id,
            reqUser.full_name AS requester_name, reqDept.department_name AS requester_department
     FROM workflow_tasks wt
     JOIN departments d ON wt.department_id = d.id
     JOIN requests r ON wt.request_id = r.id
     JOIN users reqUser ON r.requester_id = reqUser.id
     JOIN departments reqDept ON reqUser.department_id = reqDept.id
     LEFT JOIN users u ON wt.assigned_user_id = u.id
     LEFT JOIN users cu ON wt.claimed_by = cu.id
     LEFT JOIN users compu ON wt.completed_by = compu.id
     ${where}
     ORDER BY wt.created_at DESC, wt.task_order ASC`,
    params
  );
  return rows;
}

async function findById(id, connection = pool) {
  const [rows] = await connection.query(
    `SELECT wt.*, d.department_name,
            u.full_name AS assigned_user_name,
            cu.full_name AS claimed_by_name,
            compu.full_name AS completed_by_name
     FROM workflow_tasks wt
     JOIN departments d ON wt.department_id = d.id
     LEFT JOIN users u ON wt.assigned_user_id = u.id
     LEFT JOIN users cu ON wt.claimed_by = cu.id
     LEFT JOIN users compu ON wt.completed_by = compu.id
     WHERE wt.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function updateTask(connection, taskId, updates) {
  const fields = [];
  const values = [];
  for (const key of [
    'assigned_user_id',
    'claimed_by',
    'claimed_at',
    'completed_by',
    'assignment_mode',
    'task_status',
    'task_comment',
    'po_number',
    'reminder_level',
    'started_at',
    'reassigned_at',
    'escalated_at',
    'completed_at',
  ]) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(updates[key]);
    }
  }
  if (fields.length === 0) return;
  values.push(taskId);
  await connection.query(`UPDATE workflow_tasks SET ${fields.join(', ')} WHERE id = ?`, values);
}

module.exports = {
  createTask,
  findByRequestId,
  findAll,
  findById,
  updateTask,
};
