const authService = require('../services/authService');
const env = require('../config/environment');
const { success } = require('../utils/responseHandler');

function getCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
  };
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);

    res.cookie('flowpilot_token', result.token, {
      ...getCookieOptions(),
      maxAge: 12 * 60 * 60 * 1000,
    });

    return success(res, result, 'Signed in successfully');
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout(req.tokenMeta);
    res.clearCookie('flowpilot_token', getCookieOptions());
    return success(res, { loggedOut: true }, 'Signed out successfully');
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return success(res, { user: authService.sanitizeUser(req.user) }, 'Authenticated user');
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    await authService.changePassword(req.user.id, currentPassword, newPassword);
    return success(res, { changed: true }, 'Password updated successfully');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  logout,
  me,
  changePassword,
};
