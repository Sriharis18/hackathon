const express = require('express');
const { z } = require('zod');
const aiController = require('../controllers/aiController');
const authenticate = require('../middleware/authenticate');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

const analyseSchema = z.object({
  prompt: z.string().min(4, 'Please describe your request.'),
});

router.use(authenticate);
router.post('/analyse-request', validateRequest(analyseSchema), aiController.analyseRequest);

module.exports = router;
