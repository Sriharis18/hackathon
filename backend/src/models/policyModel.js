const { pool } = require('../config/database');

async function findAll(onlyActive = false, connection = pool) {
  const where = onlyActive ? 'WHERE p.is_active = 1' : '';
  const [rows] = await connection.query(
    `SELECT p.*, d.department_name AS required_department_name, r.role_name AS required_role_name
     FROM policies p
     LEFT JOIN departments d ON p.required_department_id = d.id
     LEFT JOIN roles r ON p.required_role_id = r.id
     ${where}
     ORDER BY p.approval_order ASC, p.id ASC`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT p.*, d.department_name AS required_department_name, r.role_name AS required_role_name
     FROM policies p
     LEFT JOIN departments d ON p.required_department_id = d.id
     LEFT JOIN roles r ON p.required_role_id = r.id
     WHERE p.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createPolicy(data) {
  const [cnt] = await pool.query('SELECT COUNT(*) AS c FROM policies');
  const code = data.policy_code || `POL-${String((cnt[0]?.c || 0) + 1).padStart(3, '0')}`;
  const [result] = await pool.query(
    `INSERT INTO policies (
      policy_code, policy_name, policy_category, policy_description, explanation,
      condition_type, condition_value, required_department_id, required_role_id,
      approval_order, reminder_1_hours, reminder_2_hours, auto_reassign_hours, escalation_hours,
      is_active, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      code,
      data.policy_name,
      data.policy_category || 'All',
      data.policy_description,
      data.explanation || data.policy_description,
      data.condition_type || 'amount_above',
      data.condition_value !== undefined ? String(data.condition_value) : '0',
      data.required_department_id || null,
      data.required_role_id || null,
      data.approval_order || 1,
      Number(data.reminder_1_hours || 4),
      Number(data.reminder_2_hours || 12),
      Number(data.auto_reassign_hours || 24),
      Number(data.escalation_hours || 48),
      data.is_active === undefined ? 1 : Number(Boolean(data.is_active)),
      data.created_by || null,
    ]
  );
  return findById(result.insertId);
}

async function updatePolicy(id, data) {
  const fields = [];
  const values = [];
  const allowed = [
    'policy_name',
    'policy_category',
    'policy_description',
    'explanation',
    'condition_type',
    'condition_value',
    'required_department_id',
    'required_role_id',
    'approval_order',
    'reminder_1_hours',
    'reminder_2_hours',
    'auto_reassign_hours',
    'escalation_hours',
    'is_active',
  ];
  for (const key of allowed) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(key === 'is_active' ? Number(Boolean(data[key])) : data[key]);
    }
  }
  if (fields.length > 0) {
    values.push(id);
    await pool.query(`UPDATE policies SET ${fields.join(', ')} WHERE id = ?`, values);
  }
  return findById(id);
}

module.exports = {
  findAll,
  findById,
  createPolicy,
  updatePolicy,
};
