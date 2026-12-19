const { error } = require('../utils/responseHandler');

class AppError extends Error {
  constructor(message, statusCode = 400, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

function notFoundHandler(req, res) {
  return error(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error('[FlowPilot Error]', err);
  }
  return error(
    res,
    err.message || 'Internal server error',
    statusCode,
    err.details || undefined
  );
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
