const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const settingsController = require('../controllers/settingsController');
const { requireAuth } = require('../middleware/auth');
const { imageUpload, fieldsOnly } = require('../utils/photoUpload');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(settingsController.get));
router.patch(
  '/profile',
  requireAuth,
  imageUpload('logo'),
  asyncHandler(settingsController.updateProfile)
);
router.patch('/business', requireAuth, fieldsOnly(), asyncHandler(settingsController.updateBusiness));
router.patch('/preferences', requireAuth, fieldsOnly(), asyncHandler(settingsController.updatePreferences));
router.post('/change-password', requireAuth, fieldsOnly(), asyncHandler(settingsController.changePassword));

module.exports = router;