const escalationService = require('../services/escalationService');
const slaWatchdogService = require('../services/slaWatchdogService');
const { success } = require('../utils/responseHandler');

async function getBottlenecks(_req, res, next) {
  try {
    const bottlenecks = await escalationService.scanAndDetectBottlenecks();
    return success(res, bottlenecks);
  } catch (err) {
    return next(err);
  }
}

async function runWatchdogNow(_req, res, next) {
  try {
    const result = await slaWatchdogService.runSlaWatchdogCycle({ force: true });
    return success(res, result, 'SLA Watchdog scan executed');
  } catch (err) {
    return next(err);
  }
}

async function getDepartmentPerformance(_req, res, next) {
  try {
    const performance = await escalationService.getDepartmentPerformance();
    return success(res, performance);
  } catch (err) {
    return next(err);
  }
}

async function getRequestStatistics(_req, res, next) {
  try {
    const stats = await escalationService.getRequestStatistics();
    return success(res, stats);
  } catch (err) {
    return next(err);
  }
}

async function getHistoricalBottlenecks(_req, res, next) {
  try {
    const data = await escalationService.getHistoricalBottlenecks();
    return success(res, data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getBottlenecks,
  runWatchdogNow,
  getDepartmentPerformance,
  getRequestStatistics,
  getHistoricalBottlenecks,
};
