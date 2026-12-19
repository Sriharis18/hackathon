const approvalModel = require('../models/approvalModel');
const workflowEngine = require('../services/workflowEngine');
const { success } = require('../utils/responseHandler');

async function getPendingApprovals(req, res, next) {
  try {
    const pending = await approvalModel.findPendingForUser(req.user);
    return success(res, pending);
  } catch (err) {
    return next(err);
  }
}

async function getApprovalHistory(req, res, next) {
  try {
    const history = await approvalModel.findHistory(req.user);
    return success(res, history);
  } catch (err) {
    return next(err);
  }
}

async function approve(req, res, next) {
  try {
    const { comment } = req.body || {};
    const result = await workflowEngine.advanceWorkflowAtTask(req.params.id, req.user, {
      comment,
      isApproval: true,
    });
    return success(res, result, 'Approval granted and workflow advanced');
  } catch (err) {
    return next(err);
  }
}

async function reject(req, res, next) {
  try {
    const { reason } = req.body || {};
    const result = await workflowEngine.rejectWorkflowAtTask(req.params.id, req.user, reason);
    return success(res, result, 'Request rejected and workflow stopped');
  } catch (err) {
    return next(err);
  }
}

async function requestClarification(req, res, next) {
  try {
    const { question } = req.body || {};
    const result = await workflowEngine.requestClarificationAtTask(req.params.id, req.user, question);
    return success(res, result, 'Clarification requested');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPendingApprovals,
  getApprovalHistory,
  approve,
  reject,
  requestClarification,
};
