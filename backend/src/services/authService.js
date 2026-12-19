const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/environment');
const { pool } = require('../config/database');
const userModel = require('../models/userModel');
const { AppError } = require('../middleware/errorHandler');

function signUserToken(user) {
  const jti = crypto.randomUUID();
  const payload = {
    sub: user.id,
    role: user.role_name,
    department_id: user.department_id,
    jti,
  };
  const token = jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn });
  return { token, jti };
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

async function login(email, password) {
  const user = await userModel.findByEmail(email);
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (user.account_status !== 'active') {
    throw new AppError('This account has been deactivated by an administrator.', 403);
  }
  const matches = await bcrypt.compare(password, user.password_hash);
  if (!matches) {
    throw new AppError('Invalid email or password.', 401);
  }

  const { token } = signUserToken(user);
  return {
    token,
    user: sanitizeUser(user),
  };
}

async function logout(tokenMeta) {
  if (tokenMeta?.jti && tokenMeta?.exp) {
    const expiresAt = new Date(tokenMeta.exp * 1000);
    await pool.query(
      'INSERT IGNORE INTO revoked_tokens (token_jti, expires_at) VALUES (?, ?)',
      [tokenMeta.jti, expiresAt]
    );
  }
  return { loggedOut: true };
}

async function changePassword(userId, currentPassword, newPassword) {
  const [rows] = await pool.query('SELECT id, password_hash FROM users WHERE id = ? LIMIT 1', [userId]);
  if (rows.length === 0) throw new AppError('User not found.', 404);

  const matches = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!matches) throw new AppError('Current password is incorrect.', 400);

  const nextHash = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, userId]);
  return { changed: true };
}

module.exports = {
  login,
  logout,
  changePassword,
  sanitizeUser,
};
