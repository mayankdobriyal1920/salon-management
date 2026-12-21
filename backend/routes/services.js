const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const serviceController = require('../controllers/serviceController');
const { requireAuth } = require('../middleware/auth');
const { imageUpload } = require('../utils/photoUpload');

const router = Router();

// Every services route is tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(serviceController.list));
router.post(
  '/',
  requireAuth,
  imageUpload('image'),
  asyncHandler(serviceController.create)
);
router.patch(
  '/:id',
  requireAuth,
  imageUpload('image'),
  asyncHandler(serviceController.update)
);
router.delete(
  '/:id',
  requireAuth,
  asyncHandler(serviceController.remove)
);

module.exports = router;