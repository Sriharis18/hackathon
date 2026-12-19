const { pool } = require('../config/database');

async function findAll() {
  const [rows] = await pool.query(
    `SELECT d.*,
            u.full_name AS head_name, u.designation AS head_designation, u.is_out_of_office AS head_is_ooo,
            bu.full_name AS backup_head_name, bu.designation AS backup_head_designation,
            (SELECT COUNT(*) FROM users us WHERE us.department_id = d.id AND us.account_status = 'active') AS member_count
     FROM departments d
     LEFT JOIN users u ON d.department_head_id = u.id
     LEFT JOIN users bu ON d.backup_head_id = bu.id
     ORDER BY d.id ASC`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM departments WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function findByName(name) {
  const [rows] = await pool.query(
    'SELECT * FROM departments WHERE LOWER(department_name) = LOWER(?) LIMIT 1',
    [name]
  );
  return rows[0] || null;
}

async function updateDepartment(id, data) {
  const fields = [];
  const values = [];
  for (const key of ['department_head_id', 'backup_head_id', 'sla_hours', 'budget_limit', 'department_description']) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(data[key] === '' ? null : data[key]);
    }
  }
  if (fields.length > 0) {
    values.push(id);
    await pool.query(`UPDATE departments SET ${fields.join(', ')} WHERE id = ?`, values);
  }
  const all = await findAll();
  return all.find((d) => d.id === Number(id)) || null;
}

module.exports = {
  findAll,
  findById,
  findByName,
  updateDepartment,
};
