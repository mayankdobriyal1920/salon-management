const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const addonController = require('../controllers/addonController');
const { requireAuth } = require('../middleware/auth');
const { imageUpload } = require('../utils/photoUpload');

const router = Router();

// Every addons route is tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(addonController.list));
router.post(
  '/',
  requireAuth,
  imageUpload('image'),
  asyncHandler(addonController.create)
);
router.patch(
  '/:id',
  requireAuth,
  imageUpload('image'),
  asyncHandler(addonController.update)
);
router.delete(
  '/:id',
  requireAuth,
  asyncHandler(addonController.remove)
);

module.exports = router;