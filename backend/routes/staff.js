const { Router } = require('express');
const multer = require('multer');
const asyncHandler = require('../utils/asyncHandler');
const staffController = require('../controllers/staffController');
const { requireAuth } = require('../middleware/auth');
const ApiError = require('../utils/ApiError');
const { MAX_PHOTO_BYTES } = require('../utils/storage');

const router = Router();

// Photos stay in memory: they are streamed straight to R2, never to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp)$/.test(file.mimetype)) return cb(null, true);
    cb(
      new ApiError(400, 'Photo must be a JPEG, PNG or WebP image.', {
        code: 'INVALID_PHOTO_TYPE',
      })
    );
  },
});

// Translate multer failures (e.g. oversized files) into typed API errors.
function uploadPhoto(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (err) {
      const tooLarge = err.code === 'LIMIT_FILE_SIZE';
      return next(
        new ApiError(
          400,
          tooLarge ? 'Photo must be 5 MB or smaller.' : 'Photo upload failed.',
          { code: tooLarge ? 'PHOTO_TOO_LARGE' : 'INVALID_PHOTO' }
        )
      );
    }
    next();
  });
}

// Every staff route is tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(staffController.list));
router.post(
  '/',
  requireAuth,
  uploadPhoto,
  asyncHandler(staffController.create)
);
router.patch(
  '/:id',
  requireAuth,
  uploadPhoto,
  asyncHandler(staffController.update)
);
router.delete(
  '/:id',
  requireAuth,
  asyncHandler(staffController.remove)
);

module.exports = router;