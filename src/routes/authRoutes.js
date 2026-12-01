const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/auth');
const validate = require('../middleware/validate');
const { loginSchema } = require('../validators/schemas');

// Batasi percobaan login yang gagal (brute force protection)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: (req) => req.method === 'OPTIONS',
  message: {
    success: false,
    message: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.'
  }
});

// POST login (public)
router.post('/login', loginLimiter, validate(loginSchema), authController.login);

// GET profile (protected)
router.get('/profile', authMiddleware, authController.profile);

module.exports = router;
