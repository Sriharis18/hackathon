const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const auditService = require('../services/auditService');
const { success } = require('../utils/responseHandler');
const { AppError } = require('../middleware/errorHandler');

async function listUsers(_req, res, next) {
  try {
    const users = await userModel.findAll();
    return success(res, users);
  } catch (err) {
    return next(err);
  }
}

async function listRoles(_req, res, next) {
  try {
    const roles = await userModel.findAllRoles();
    return success(res, roles);
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const existing = await userModel.findByEmail(req.body.email);
    if (existing) {
      return next(new AppError('An employee with this email already exists.', 409));
    }

    const passwordHash = await bcrypt.hash(req.body.password || 'Demo@123', 10);
    const created = await userModel.createUser({
      ...req.body,
      password_hash: passwordHash,
    });

    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Employee Added',
      action_description: `Added employee ${created.full_name} (${created.department_name}, ${created.role_name}).`,
    });

    return success(res, created, 'Employee created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const updated = await userModel.updateUser(req.params.id, req.body);
    if (!updated) {
      return next(new AppError('Employee not found.', 404));
    }

    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Employee Updated',
      action_description: `Updated employee record for ${updated.full_name} (${updated.account_status}).`,
    });

    return success(res, updated, 'Employee updated');
  } catch (err) {
    return next(err);
  }
}

async function updateMyAvailability(req, res, next) {
  try {
    const { is_out_of_office, backup_delegate_id } = req.body;
    const updated = await userModel.updateUser(req.user.id, {
      is_out_of_office,
      backup_delegate_id,
    });

    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Availability & Delegate Updated',
      action_description: `${updated.full_name} set Out-of-Office=${Boolean(updated.is_out_of_office)} (Backup Delegate: ${updated.backup_delegate_name || 'None'}).`,
      policy_reference: 'POL-005',
    });

    return success(res, updated, 'Availability & backup delegate updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUsers,
  listRoles,
  createUser,
  updateUser,
  updateMyAvailability,
};
