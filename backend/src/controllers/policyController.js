const { pool } = require('../config/database');
const policyModel = require('../models/policyModel');
const policyEngine = require('../services/policyEngine');
const auditService = require('../services/auditService');
const { success } = require('../utils/responseHandler');
const { AppError } = require('../middleware/errorHandler');

async function listPolicies(_req, res, next) {
  try {
    const policies = await policyModel.findAll(false);
    const [vendors] = await pool.query('SELECT * FROM vendors ORDER BY id ASC');
    return success(res, { policies, vendors });
  } catch (err) {
    return next(err);
  }
}

async function evaluatePreview(req, res, next) {
  try {
    const { category, amount, vendorName, quotesCount, description } = req.body;
    const evaluation = await policyEngine.evaluatePolicies({
      category,
      amount,
      vendorName,
      quotesCount: quotesCount || 0,
      requesterDeptId: req.user?.department_id || null,
      description: description || '',
    });
    return success(res, evaluation);
  } catch (err) {
    return next(err);
  }
}

async function createPolicy(req, res, next) {
  try {
    const created = await policyModel.createPolicy({
      ...req.body,
      created_by: req.user.id,
    });
    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Policy Created',
      action_description: `Created policy ${created.policy_code}: ${created.policy_name}.`,
      policy_reference: created.policy_code,
    });
    return success(res, created, 'Policy created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updatePolicy(req, res, next) {
  try {
    const updated = await policyModel.updatePolicy(req.params.id, req.body);
    if (!updated) return next(new AppError('Policy not found.', 404));
    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Policy Updated',
      action_description: `Updated policy ${updated.policy_code}: ${updated.policy_name}.`,
      policy_reference: updated.policy_code,
    });
    return success(res, updated, 'Policy updated');
  } catch (err) {
    return next(err);
  }
}

async function togglePolicy(req, res, next) {
  try {
    const existing = await policyModel.findById(req.params.id);
    if (!existing) return next(new AppError('Policy not found.', 404));
    const updated = await policyModel.updatePolicy(existing.id, { is_active: !existing.is_active });
    await auditService.logAction(null, {
      performed_by: req.user.id,
      action_type: 'Policy Toggled',
      action_description: `${updated.is_active ? 'Activated' : 'Deactivated'} policy ${updated.policy_code}.`,
      policy_reference: updated.policy_code,
    });
    return success(res, updated, 'Policy status toggled');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listPolicies,
  evaluatePreview,
  createPolicy,
  updatePolicy,
  togglePolicy,
};
