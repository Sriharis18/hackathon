const auditService = require('../services/auditService');
const requestModel = require('../models/requestModel');
const { success } = require('../utils/responseHandler');
const { AppError } = require('../middleware/errorHandler');

async function getAllAuditLogs(req, res, next) {
  try {
    const logs = await auditService.getAllLogs(req.query.limit || 200);
    return success(res, logs);
  } catch (err) {
    return next(err);
  }
}

async function getRequestAuditLogs(req, res, next) {
  try {
    const request = await requestModel.findByIdOrNumber(req.params.requestId);
    if (!request) return next(new AppError('Request not found.', 404));
    const logs = await auditService.getLogsForRequest(request.id);
    return success(res, logs);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAllAuditLogs,
  getRequestAuditLogs,
};
