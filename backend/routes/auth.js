const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const authController = require('../controllers/authController');
const { forgotPassword, resetPassword } = require('../controllers/authController.forgot');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', asyncHandler(authController.status));
router.post('/register', asyncHandler(authController.register));
router.post('/customer-register', asyncHandler(authController.customerRegister));
router.post('/customer-login', asyncHandler(authController.customerLogin));
router.post('/verify-otp', asyncHandler(authController.verifyOtp));
router.post('/resend-otp', asyncHandler(authController.resendOtp));
router.post('/login', asyncHandler(authController.login));
router.post('/forgot-password', asyncHandler(forgotPassword));
router.post('/reset-password', asyncHandler(resetPassword));
router.get('/me', requireAuth, asyncHandler(authController.me));
router.post('/logout', requireAuth, asyncHandler(authController.logout));
router.post('/lock', requireAuth, asyncHandler(authController.lock));
router.post('/unlock', requireAuth, asyncHandler(authController.unlock));

module.exports = router;
