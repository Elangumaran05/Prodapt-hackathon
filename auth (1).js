const express = require('express');
const rateLimit = require('express-rate-limit');
const { signup, login } = require('../controllers/authController');

const router = express.Router();

// Slow down brute-force attempts on login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { message: 'Too many login attempts. Please try again later.' },
});

router.post('/signup', signup);
router.post('/login', loginLimiter, login);

module.exports = router;
