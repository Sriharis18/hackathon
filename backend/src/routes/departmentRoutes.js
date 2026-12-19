const express = require('express');
const { z } = require('zod');
const departmentController = require('../controllers/departmentController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

const updateDeptSchema = z.object({
  department_head_id: z.number().int().positive().nullable().optional(),
  backup_head_id: z.number().int().positive().nullable().optional(),
  sla_hours: z.number().int().positive().optional(),
  budget_limit: z.number().nonnegative().optional(),
  department_description: z.string().optional(),
});

router.use(authenticate);
router.get('/', departmentController.listDepartments);
router.put('/:id', authorize('super_admin', 'company_admin'), validateRequest(updateDeptSchema), departmentController.updateDepartment);

module.exports = router;
