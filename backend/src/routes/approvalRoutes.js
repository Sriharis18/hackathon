const express = require('express');
const { z } = require('zod');
const approvalController = require('../controllers/approvalController');
const authenticate = require('../middleware/authenticate');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

const rejectSchema = z.object({
  reason: z.string().min(3, 'Rejection reason is required'),
});

const clarifySchema = z.object({
  question: z.string().min(3, 'Clarification question is required'),
});

router.use(authenticate);
router.get('/pending', approvalController.getPendingApprovals);
router.get('/history', approvalController.getApprovalHistory);
router.post('/:id/approve', approvalController.approve);
router.post('/:id/reject', validateRequest(rejectSchema), approvalController.reject);
router.post('/:id/request-clarification', validateRequest(clarifySchema), approvalController.requestClarification);

module.exports = router;
