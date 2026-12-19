const express = require('express');
const workflowController = require('../controllers/workflowController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.get('/', workflowController.listWorkflows);

module.exports = router;
