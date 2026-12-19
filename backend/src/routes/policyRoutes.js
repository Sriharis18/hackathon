const express = require('express');
const policyController = require('../controllers/policyController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = express.Router();

router.use(authenticate);
router.get('/', policyController.listPolicies);
router.post('/evaluate', policyController.evaluatePreview);
router.post('/', authorize('super_admin', 'company_admin'), policyController.createPolicy);
router.put('/:id', authorize('super_admin', 'company_admin'), policyController.updatePolicy);
router.patch('/:id/toggle', authorize('super_admin', 'company_admin'), policyController.togglePolicy);

module.exports = router;
