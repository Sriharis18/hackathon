const jwt = require('jsonwebtoken');
const env = require('../config/environment');
const { pool } = require('../config/database');
const { AppError } = require('./errorHandler');

async function authenticate(req, _res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.flowpilot_token) {
      token = req.cookies.flowpilot_token;
    }

    if (!token) {
      return next(new AppError('Authentication required. Please sign in.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwt.secret);
    } catch {
      return next(new AppError('Invalid or expired session token.', 401));
    }

    // Check token revocation table (supports secure logout)
    if (decoded.jti) {
      const [revoked] = await pool.query(
        'SELECT id FROM revoked_tokens WHERE token_jti = ? LIMIT 1',
        [decoded.jti]
      );
      if (revoked.length > 0) {
        return next(new AppError('Session has been signed out. Please sign in again.', 401));
      }
    }

    // Always load authoritative role & department from MySQL
    const [rows] = await pool.query(
      `SELECT u.id, u.employee_id, u.full_name, u.email, u.department_id, u.role_id,
              u.reporting_manager_id, u.backup_delegate_id, u.is_out_of_office,
              u.designation, u.phone, u.location, u.account_status,
              r.role_name, d.department_name, d.department_code
       FROM users u
       JOIN roles r ON u.role_id = r.id
       JOIN departments d ON u.department_id = d.id
       WHERE u.id = ? LIMIT 1`,
      [decoded.sub]
    );

    if (rows.length === 0) {
      return next(new AppError('User account no longer exists.', 401));
    }

    const user = rows[0];
    if (user.account_status !== 'active') {
      return next(new AppError('Account is deactivated. Contact administrator.', 403));
    }

    req.user = user;
    req.tokenMeta = { jti: decoded.jti, exp: decoded.exp };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = authenticate;
