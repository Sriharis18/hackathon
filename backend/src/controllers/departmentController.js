const departmentModel = require('../models/departmentModel');
const auditService = require('../services/auditService');
const { success } = require('../utils/responseHandler');
const { AppError } = require('../middleware/errorHandler');

async function listDepartments(_req, res, next) {
  try {
    const departments = await departmentModel.findAll();
    return success(res, departments);
  } catch (err) {
    return next(err);
  }
}

async function updateDepartment(req, res, next) {
  try {
    const updated = await departmentModel.updateDepartment(req.params.id, req.body);
    if (!updated) return next(new AppError('Department not found.', 404));

    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Department Updated',
      action_description: `Updated department ${updated.department_name} configuration.`,
    });

    return success(res, updated, 'Department updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listDepartments,
  updateDepartment,
};
