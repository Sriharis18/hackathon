const workflowModel = require('../models/workflowModel');
const taskModel = require('../models/taskModel');
const { success } = require('../utils/responseHandler');

async function listWorkflows(_req, res, next) {
  try {
    const workflows = await workflowModel.findAll();
    const tasks = await taskModel.findAll();
    return success(res, { workflows, tasks });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listWorkflows,
};
