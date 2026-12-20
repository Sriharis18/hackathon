const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');
const requestModel = require('../models/requestModel');
const taskModel = require('../models/taskModel');
const workflowModel = require('../models/workflowModel');
const requestService = require('../services/requestService');
const workflowEngine = require('../services/workflowEngine');
const escalationService = require('../services/escalationService');
const auditService = require('../services/auditService');
const { success } = require('../utils/responseHandler');
const { AppError } = require('../middleware/errorHandler');

function canViewRequest(user, request, tasksForReq = []) {
  if (['super_admin', 'company_admin', 'management'].includes(user.role_name)) return true;
  if (request.requester_id === user.id) return true;
  if (request.current_assigned_user_id === user.id) return true;
  if (user.role_name === 'reporting_manager' && request.requester_manager_id === user.id) return true;
  if (user.role_name !== 'employee' && request.current_department_id === user.department_id) return true;
  if (tasksForReq.some((t) => t.assigned_user_id === user.id || (user.role_name !== 'employee' && t.department_id === user.department_id))) {
    return true;
  }
  return false;
}

async function createRequest(req, res, next) {
  try {
    if (req.user.role_name === 'super_admin') {
      return next(new AppError('Super Admin accounts oversee workflows and cannot submit employee requests.', 403));
    }
    const created = await requestService.createAndRouteRequest(req.body, req.user);
    return success(res, created, 'Request submitted and workflow generated', 201);
  } catch (err) {
    return next(err);
  }
}

async function listRequests(req, res, next) {
  try {
    const role = req.user.role_name;
    const filters = {};
    if (req.query.status) filters.status = req.query.status;
    if (req.query.category) filters.category = req.query.category;

    if (role === 'employee') {
      filters.requesterId = req.user.id;
    } else if (role === 'reporting_manager') {
      filters.managerId = req.user.id;
    } else if (!['super_admin', 'company_admin', 'management'].includes(role)) {
      filters.departmentId = req.user.department_id;
    }

    const requests = await requestModel.findAll(filters);
    return success(res, requests);
  } catch (err) {
    return next(err);
  }
}

async function getMyRequests(req, res, next) {
  try {
    const requests = await requestModel.findAll({ requesterId: req.user.id });
    return success(res, requests);
  } catch (err) {
    return next(err);
  }
}

async function getRequestById(req, res, next) {
  try {
    const request = await requestModel.findByIdOrNumber(req.params.id);
    if (!request) return next(new AppError('Request not found.', 404));

    const tasks = await taskModel.findByRequestId(request.id);
    if (!canViewRequest(req.user, request, tasks)) {
      return next(new AppError('You do not have permission to view this request.', 403));
    }

    const workflow = await workflowModel.findByRequestId(request.id);
    const logs = await auditService.getLogsForRequest(request.id);
    return success(res, { request, workflow, tasks, logs });
  } catch (err) {
    return next(err);
  }
}

async function updateRequest(req, res, next) {
  try {
    const request = await requestModel.findByIdOrNumber(req.params.id);
    if (!request) return next(new AppError('Request not found.', 404));
    if (request.requester_id !== req.user.id && !['super_admin', 'company_admin'].includes(req.user.role_name)) {
      return next(new AppError('Forbidden.', 403));
    }

    const { title, description, businessJustification, priority } = req.body;
    await pool.query(
      `UPDATE requests SET
        request_title = COALESCE(?, request_title),
        request_description = COALESCE(?, request_description),
        business_justification = COALESCE(?, business_justification),
        priority = COALESCE(?, priority)
       WHERE id = ?`,
      [title || null, description || null, businessJustification || null, priority || null, request.id]
    );
    const updated = await requestModel.findByIdOrNumber(request.id);
    return success(res, updated, 'Request updated');
  } catch (err) {
    return next(err);
  }
}

async function getTracking(req, res, next) {
  try {
    const request = await requestModel.findByIdOrNumber(req.params.id || req.params.requestId);
    if (!request) return next(new AppError('Request not found.', 404));

    const tasks = await taskModel.findByRequestId(request.id);
    if (!canViewRequest(req.user, request, tasks)) {
      return next(new AppError('You do not have permission to track this request.', 403));
    }

    const workflow = await workflowModel.findByRequestId(request.id);
    const logs = await auditService.getLogsForRequest(request.id);
    const [approvals] = await pool.query(
      `SELECT a.*, u.full_name AS approver_name FROM approvals a
       JOIN users u ON a.approver_id = u.id
       WHERE a.request_id = ? ORDER BY a.created_at ASC`,
      [request.id]
    );

    const completedSteps = tasks.filter((t) => ['completed', 'approved'].includes(t.task_status)).length;
    const totalSteps = tasks.length || 1;
    const progressPercentage = request.current_status === 'Completed'
      ? 100
      : Math.round((completedSteps / totalSteps) * 100);

    const activeTasks = tasks.filter((t) =>
      ['waiting_approval', 'in_progress', 'delayed', 'escalated', 'clarification_requested'].includes(t.task_status)
    );
    const currentTask = activeTasks[0] || null;

    return success(res, {
      request,
      workflow,
      tasks,
      approvals,
      executionHistory: logs,
      currentTask,
      activeTasks,
      totalSteps,
      completedSteps,
      pendingSteps: totalSteps - completedSteps,
      progressPercentage,
      delayInfo: request.delay_reason || null,
    });
  } catch (err) {
    return next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const request = await requestModel.findByIdOrNumber(req.params.id || req.params.requestId);
    if (!request) return next(new AppError('Request not found.', 404));

    const tasks = await taskModel.findByRequestId(request.id);
    if (!canViewRequest(req.user, request, tasks)) {
      return next(new AppError('Forbidden.', 403));
    }

    const logs = await auditService.getLogsForRequest(request.id);
    return success(res, logs);
  } catch (err) {
    return next(err);
  }
}

async function submitClarification(req, res, next) {
  try {
    const result = await workflowEngine.submitClarificationResponse(
      req.params.id,
      req.user,
      req.body.response
    );
    return success(res, result, 'Clarification submitted and workflow resumed');
  } catch (err) {
    return next(err);
  }
}

async function escalate(req, res, next) {
  try {
    const result = await escalationService.escalateRequest(
      req.params.id,
      req.user,
      req.body.reason
    );
    return success(res, result, 'Request escalated to Senior Management');
  } catch (err) {
    return next(err);
  }
}

async function getInboxKit(_req, res, next) {
  try {
    const inboxPath = path.resolve(__dirname, '../../../ps2_mock_company_kit/ps2_mock_company/requests/inbox.json');
    const raw = fs.readFileSync(inboxPath, 'utf8');
    const items = JSON.parse(raw);
    return success(res, items);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createRequest,
  listRequests,
  getMyRequests,
  getRequestById,
  updateRequest,
  getTracking,
  getHistory,
  submitClarification,
  escalate,
  getInboxKit,
};
