const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const messageController = require('../controllers/messageController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// T30: appointment reminders and promotions. Sending goes through the fake
// message provider in tests (no real messages) and can be overridden in
// production.

router.get('/preferences', requireAuth, asyncHandler(messageController.preferences));
router.post('/preferences', requireAuth, asyncHandler(messageController.setPreferences));
router.post('/reminders', requireAuth, asyncHandler(messageController.createReminder));
router.get('/reminders', requireAuth, asyncHandler(messageController.listReminders));
router.post('/reminders/:id/cancel', requireAuth, asyncHandler(messageController.cancelReminder));
router.post('/reminders/:id/send', requireAuth, asyncHandler(messageController.sendReminder));

module.exports = router;