const express = require('express');
const taskController = require('../controllers/taskController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);
router.get('/my-tasks', taskController.getMyTasks);
router.get('/department/:departmentId', taskController.getDepartmentTasks);
router.get('/:id', taskController.getTaskById);
router.put('/:id/assign', taskController.assignTask);
router.post('/:id/claim', taskController.claimTask);
router.put('/:id/start', taskController.startTask);
router.put('/:id/complete', taskController.completeTask);
router.put('/:id/comment', taskController.commentTask);

module.exports = router;
