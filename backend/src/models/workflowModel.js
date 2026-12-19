const { pool } = require('../config/database');

async function create(connection, data) {
  const [result] = await connection.query(
    `INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps)
     VALUES (?, ?, ?, ?, ?)`,
    [
      data.request_id,
      data.workflow_name,
      data.workflow_status || 'active',
      data.current_step || 1,
      data.total_steps || 1,
    ]
  );
  return result.insertId;
}

async function findByRequestId(requestId, connection = pool) {
  const [rows] = await connection.query(
    'SELECT * FROM workflows WHERE request_id = ? ORDER BY id DESC LIMIT 1',
    [requestId]
  );
  return rows[0] || null;
}

async function findAll() {
  const [rows] = await pool.query(
    `SELECT w.*, r.request_number, r.request_title, r.current_status
     FROM workflows w
     JOIN requests r ON w.request_id = r.id
     ORDER BY w.created_at DESC`
  );
  return rows;
}

async function updateProgress(connection, workflowId, updates) {
  const fields = [];
  const values = [];
  for (const key of ['workflow_status', 'current_step', 'completed_at']) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(updates[key]);
    }
  }
  if (fields.length === 0) return;
  values.push(workflowId);
  await connection.query(`UPDATE workflows SET ${fields.join(', ')} WHERE id = ?`, values);
}

module.exports = {
  create,
  findByRequestId,
  findAll,
  updateProgress,
};
