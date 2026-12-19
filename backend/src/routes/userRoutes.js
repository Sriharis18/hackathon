const express = require('express');
const { z } = require('zod');
const userController = require('../controllers/userController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

const createUserSchema = z.object({
  full_name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6).optional(),
  department_id: z.number().int().positive(),
  role_id: z.number().int().positive(),
  reporting_manager_id: z.number().int().positive().nullable().optional(),
  designation: z.string().min(2),
  phone: z.string().optional().nullable(),
  location: z.string().optional(),
});

const updateUserSchema = z.object({
  full_name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  department_id: z.number().int().positive().optional(),
  role_id: z.number().int().positive().optional(),
  reporting_manager_id: z.number().int().positive().nullable().optional(),
  backup_delegate_id: z.number().int().positive().nullable().optional(),
  is_out_of_office: z.boolean().optional(),
  designation: z.string().min(2).optional(),
  phone: z.string().optional().nullable(),
  location: z.string().optional(),
  account_status: z.enum(['active', 'inactive']).optional(),
});

const availabilitySchema = z.object({
  is_out_of_office: z.boolean(),
  backup_delegate_id: z.number().int().positive().nullable().optional(),
});

router.use(authenticate);
router.get('/roles', userController.listRoles);
router.get('/', userController.listUsers);
router.put('/me/availability', validateRequest(availabilitySchema), userController.updateMyAvailability);
router.post('/', authorize('super_admin', 'company_admin', 'hr'), validateRequest(createUserSchema), userController.createUser);
router.put('/:id', authorize('super_admin', 'company_admin', 'hr'), validateRequest(updateUserSchema), userController.updateUser);

module.exports = router;
