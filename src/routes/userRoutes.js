const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createUserSchema, updateUserSchema, updatePasswordSchema } = require('../validators/schemas');

const { requireRole } = authMiddleware;

// GET all users (admin/owner)
router.get('/', requireRole('admin', 'owner'), userController.getAllUsers);

// GET users by toko_id (admin/owner)
router.get('/toko/:toko_id', requireRole('admin', 'owner'), userController.getUsersByToko);

// GET user by ID (self atau admin/owner; dicek di controller)
router.get('/:id', userController.getUserById);

// POST create user (admin/owner)
router.post('/', requireRole('admin', 'owner'), validate(createUserSchema), userController.createUser);

// PUT update user (self-service terbatas atau admin/owner; dicek di controller)
router.put('/:id', validate(updateUserSchema), userController.updateUser);

// PUT update password (self wajib current_password; admin/owner boleh reset)
router.put('/:id/password', validate(updatePasswordSchema), userController.updatePassword);

// DELETE user (admin/owner)
router.delete('/:id', requireRole('admin', 'owner'), userController.deleteUser);

module.exports = router;
