const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const paddleController = require('../controllers/paddleController');

// Alias for the URL registered in Paddle: /api-salon/webhooks/paddle.
// The canonical path /api/v1/subscriptions/webhook/paddle stays available too.
const router = Router();

router.post('/paddle', asyncHandler(paddleController.webhook));

module.exports = router;