const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = express.Router();

router.use(authenticate);
router.get('/bottlenecks', analyticsController.getBottlenecks);
router.get('/historical-bottlenecks', analyticsController.getHistoricalBottlenecks);
router.post('/run-watchdog', authorize('super_admin', 'company_admin', 'management', 'reporting_manager'), analyticsController.runWatchdogNow);
router.get('/department-performance', analyticsController.getDepartmentPerformance);
router.get('/request-statistics', analyticsController.getRequestStatistics);

module.exports = router;
