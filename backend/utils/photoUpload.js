// Multipart image-upload middleware factory (single named field).
// Files stay in memory and are streamed straight to R2 by the controller.
const multer = require('multer');
const ApiError = require('./ApiError');
const { MAX_PHOTO_BYTES } = require('./storage');

const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/;

function imageUpload(field) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (IMAGE_TYPES.test(file.mimetype)) return cb(null, true);
      cb(
        new ApiError(400, 'Image must be a JPEG, PNG or WebP.', {
          code: 'INVALID_IMAGE_TYPE',
        })
      );
    },
  });

  return (req, res, next) => {
    upload.single(field)(req, res, (err) => {
      if (err) {
        const tooLarge = err.code === 'LIMIT_FILE_SIZE';
        return next(
          new ApiError(
            400,
            tooLarge
              ? `Image must be ${MAX_PHOTO_BYTES / (1024 * 1024)} MB or smaller.`
              : 'Image upload failed.',
            { code: tooLarge ? 'IMAGE_TOO_LARGE' : 'INVALID_IMAGE' }
          )
        );
      }
      next();
    });
  };
}

module.exports = { imageUpload };