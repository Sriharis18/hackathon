const { pool } = require('../config/database');

async function findByEmail(email) {
  const [rows] = await pool.query(
    `SELECT u.*, r.role_name, d.department_name, d.department_code
     FROM users u
     JOIN roles r ON u.role_id = r.id
     JOIN departments d ON u.department_id = d.id
     WHERE LOWER(u.email) = LOWER(?) LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT u.id, u.employee_id, u.full_name, u.email, u.department_id, u.role_id,
            u.reporting_manager_id, u.backup_delegate_id, u.is_out_of_office,
            u.designation, u.phone, u.location, u.account_status,
            u.created_at, u.updated_at, r.role_name, d.department_name, d.department_code,
            bd.full_name AS backup_delegate_name
     FROM users u
     JOIN roles r ON u.role_id = r.id
     JOIN departments d ON u.department_id = d.id
     LEFT JOIN users bd ON u.backup_delegate_id = bd.id
     WHERE u.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function findAll() {
  const [rows] = await pool.query(
    `SELECT u.id, u.employee_id, u.full_name, u.email, u.department_id, u.role_id,
            u.reporting_manager_id, u.backup_delegate_id, u.is_out_of_office,
            u.designation, u.phone, u.location, u.account_status,
            u.created_at, r.role_name, d.department_name,
            m.full_name AS reporting_manager_name,
            bd.full_name AS backup_delegate_name
     FROM users u
     JOIN roles r ON u.role_id = r.id
     JOIN departments d ON u.department_id = d.id
     LEFT JOIN users m ON u.reporting_manager_id = m.id
     LEFT JOIN users bd ON u.backup_delegate_id = bd.id
     ORDER BY u.id ASC`
  );
  return rows;
}

async function findAllRoles() {
  const [rows] = await pool.query('SELECT * FROM roles ORDER BY id ASC');
  return rows;
}

async function createUser(data) {
  const [countRows] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
  const nextNum = (countRows[0]?.cnt || 0) + 1;
  const employeeId = data.employee_id || `NX-${String(nextNum).padStart(4, '0')}`;

  const [result] = await pool.query(
    `INSERT INTO users (employee_id, full_name, email, password_hash, department_id, role_id, reporting_manager_id, backup_delegate_id, is_out_of_office, designation, phone, location, account_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      employeeId,
      data.full_name,
      data.email,
      data.password_hash,
      data.department_id,
      data.role_id,
      data.reporting_manager_id || null,
      data.backup_delegate_id || null,
      data.is_out_of_office ? 1 : 0,
      data.designation,
      data.phone || null,
      data.location || 'Bengaluru HQ',
    ]
  );
  return findById(result.insertId);
}

async function updateUser(id, data) {
  const fields = [];
  const values = [];
  const allowed = [
    'full_name',
    'email',
    'department_id',
    'role_id',
    'reporting_manager_id',
    'backup_delegate_id',
    'is_out_of_office',
    'designation',
    'phone',
    'location',
    'account_status',
  ];
  for (const key of allowed) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      if (key === 'is_out_of_office') {
        values.push(data[key] ? 1 : 0);
      } else {
        values.push(data[key] === '' ? null : data[key]);
      }
    }
  }
  if (fields.length === 0) return findById(id);
  values.push(id);
  await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
  return findById(id);
}

module.exports = {
  findByEmail,
  findById,
  findAll,
  findAllRoles,
  createUser,
  updateUser,
};
