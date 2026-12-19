const { pool } = require('../config/database');
const taskModel = require('../models/taskModel');
const workflowEngine = require('../services/workflowEngine');
const auditService = require('../services/auditService');
const { success } = require('../utils/responseHandler');
const { AppError } = require('../middleware/errorHandler');

async function getMyTasks(req, res, next) {
  try {
    const isAdmin = ['super_admin', 'company_admin'].includes(req.user.role_name);
    const filters = isAdmin
      ? {}
      : { assignedOrDept: { userId: req.user.id, departmentId: req.user.department_id } };
    const tasks = await taskModel.findAll(filters);
    return success(res, tasks);
  } catch (err) {
    return next(err);
  }
}

async function getDepartmentTasks(req, res, next) {
  try {
    const deptId = Number(req.params.departmentId);
    const isAdmin = ['super_admin', 'company_admin', 'management'].includes(req.user.role_name);
    if (!isAdmin && req.user.department_id !== deptId) {
      return next(new AppError('Forbidden: you can only access your own department tasks.', 403));
    }
    const tasks = await taskModel.findAll({ departmentId: deptId });
    return success(res, tasks);
  } catch (err) {
    return next(err);
  }
}

async function getTaskById(req, res, next) {
  try {
    const task = await taskModel.findById(req.params.id);
    if (!task) return next(new AppError('Task not found.', 404));
    return success(res, task);
  } catch (err) {
    return next(err);
  }
}

async function assignTask(req, res, next) {
  try {
    const task = await taskModel.findById(req.params.id);
    if (!task) return next(new AppError('Task not found.', 404));
    const { userId } = req.body;
    await pool.query('UPDATE workflow_tasks SET assigned_user_id = ? WHERE id = ?', [userId, task.id]);
    await auditService.logAction(null, {
      request_id: task.request_id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: req.user.id,
      action_type: 'Task Reassigned',
      action_description: `Task "${task.task_title}" assigned to user ID ${userId}.`,
    });
    const updated = await taskModel.findById(task.id);
    return success(res, updated, 'Task assigned');
  } catch (err) {
    return next(err);
  }
}

async function startTask(req, res, next) {
  try {
    const task = await taskModel.findById(req.params.id);
    if (!task) return next(new AppError('Task not found.', 404));
    await pool.query(
      "UPDATE workflow_tasks SET task_status = 'in_progress', started_at = COALESCE(started_at, NOW()) WHERE id = ?",
      [task.id]
    );
    const updated = await taskModel.findById(task.id);
    return success(res, updated, 'Task started');
  } catch (err) {
    return next(err);
  }
}

async function completeTask(req, res, next) {
  try {
    const { comment, poNumber } = req.body || {};
    const result = await workflowEngine.advanceWorkflowAtTask(req.params.id, req.user, {
      comment,
      poNumber,
      isApproval: false,
    });
    return success(res, result, 'Department task completed and workflow advanced');
  } catch (err) {
    return next(err);
  }
}

async function commentTask(req, res, next) {
  try {
    const task = await taskModel.findById(req.params.id);
    if (!task) return next(new AppError('Task not found.', 404));
    const { comment } = req.body;
    await pool.query('UPDATE workflow_tasks SET task_comment = ? WHERE id = ?', [comment, task.id]);
    await auditService.logAction(null, {
      request_id: task.request_id,
      workflow_id: task.workflow_id,
      task_id: task.id,
      performed_by: req.user.id,
      action_type: 'Task Commented',
      action_description: `${req.user.full_name} commented on "${task.task_title}": "${comment}"`,
    });
    const updated = await taskModel.findById(task.id);
    return success(res, updated, 'Comment saved');
  } catch (err) {
    return next(err);
  }
}

async function claimTask(req, res, next) {
  try {
    const result = await workflowEngine.claimTask(req.params.id, req.user);
    return success(res, result, 'Task claimed from department queue');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyTasks,
  getDepartmentTasks,
  getTaskById,
  assignTask,
  startTask,
  completeTask,
  commentTask,
  claimTask,
};
