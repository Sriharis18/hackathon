const express = require('express');
const auditController = require('../controllers/auditController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.get('/logs', auditController.getAllAuditLogs);
router.get('/request/:requestId', auditController.getRequestAuditLogs);

module.exports = router;
