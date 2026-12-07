const express = require('express');
const router = express.Router();
const {
  getUsers,
  getAssignableUsers,
  updateUserRole,
  deleteUser,
} = require('../controllers/userController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/assignable', authorizeRoles('Admin', 'Manager', 'User'), getAssignableUsers);
router.get('/', authorizeRoles('Admin'), getUsers);
router.patch('/:id/role', authorizeRoles('Admin'), updateUserRole);
router.delete('/:id', authorizeRoles('Admin'), deleteUser);

module.exports = router;
