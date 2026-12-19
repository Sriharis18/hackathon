const { pool } = require('../config/database');

async function create(connection, { recipient_id, request_id, notification_title, notification_message, notification_type }) {
  const [result] = await connection.query(
    `INSERT INTO notifications (recipient_id, request_id, notification_title, notification_message, notification_type)
     VALUES (?, ?, ?, ?, ?)`,
    [recipient_id, request_id || null, notification_title, notification_message, notification_type]
  );
  return result.insertId;
}

async function findForUser(userId, isAdmin = false) {
  const query = isAdmin
    ? `SELECT n.*, r.request_number FROM notifications n LEFT JOIN requests r ON n.request_id = r.id ORDER BY n.created_at DESC LIMIT 100`
    : `SELECT n.*, r.request_number FROM notifications n LEFT JOIN requests r ON n.request_id = r.id WHERE n.recipient_id = ? ORDER BY n.created_at DESC LIMIT 100`;
  const [rows] = await pool.query(query, isAdmin ? [] : [userId]);
  return rows;
}

async function countUnread(userId) {
  const [rows] = await pool.query(
    'SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND is_read = 0',
    [userId]
  );
  return rows[0]?.cnt || 0;
}

async function markRead(id, userId, isAdmin = false) {
  if (isAdmin) {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
  } else {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ?', [id, userId]);
  }
}

async function markAllRead(userId) {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE recipient_id = ?', [userId]);
}

module.exports = {
  create,
  findForUser,
  countUnread,
  markRead,
  markAllRead,
};
