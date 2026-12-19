const express = require('express');
const { z } = require('zod');
const requestController = require('../controllers/requestController');
const authenticate = require('../middleware/authenticate');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

const createRequestSchema = z.object({
  title: z.string().min(3),
  category: z.string().min(2),
  description: z.string().min(3),
  amount: z.coerce.number().nonnegative().optional().default(0),
  quantity: z.coerce.number().int().positive().optional().default(1),
  requiredDate: z.string().optional().nullable(),
  vendor: z.string().optional().nullable(),
  businessJustification: z.string().min(3),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional().default('Medium'),
  rawPrompt: z.string().optional().nullable(),
  supportingDoc: z.string().optional().nullable(),
  quotesCount: z.coerce.number().int().nonnegative().optional().default(0),
  intent: z.string().optional(),
  entities: z.array(z.string()).optional(),
});

router.use(authenticate);
router.get('/inbox-kit', requestController.getInboxKit);
router.post('/', validateRequest(createRequestSchema), requestController.createRequest);
router.get('/', requestController.listRequests);
router.get('/my-requests', requestController.getMyRequests);
router.get('/:id', requestController.getRequestById);
router.put('/:id', requestController.updateRequest);
router.get('/:id/tracking', requestController.getTracking);
router.get('/:id/history', requestController.getHistory);
router.post('/:id/clarify-response', requestController.submitClarification);
router.post('/:id/escalate', requestController.escalate);

module.exports = router;
