const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const offerController = require('../controllers/offerController');
const { requireAuth } = require('../middleware/auth');
const { imageUpload } = require('../utils/photoUpload');

const router = Router();

// Every offers route is tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(offerController.list));
router.post(
  '/',
  requireAuth,
  imageUpload('image'),
  asyncHandler(offerController.create)
);
router.patch(
  '/:id',
  requireAuth,
  imageUpload('image'),
  asyncHandler(offerController.update)
);
router.delete('/:id', requireAuth, asyncHandler(offerController.remove));

module.exports = router;