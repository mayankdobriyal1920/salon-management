// Multipart image-upload middleware factory (single named field).
// Files stay in memory and are streamed straight to R2 by the controller.
const multer = require('multer');
const ApiError = require('./ApiError');
const { MAX_PHOTO_BYTES, MAX_DOCUMENT_BYTES } = require('./storage');

const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/;
const DOCUMENT_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp',
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv',
]);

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

/** Multipart document upload middleware (single named field, up to 10 MB). */
function documentUpload(field) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (DOCUMENT_TYPES.has(file.mimetype)) return cb(null, true);
      cb(
        new ApiError(400, 'Unsupported file type. Upload PDF, Word, Excel, text or an image.', {
          code: 'INVALID_DOCUMENT_TYPE',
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
              ? `Document must be ${MAX_DOCUMENT_BYTES / (1024 * 1024)} MB or smaller.`
              : 'Document upload failed.',
            { code: tooLarge ? 'DOCUMENT_TOO_LARGE' : 'INVALID_DOCUMENT' }
          )
        );
      }
      next();
    });
  };
}

/** Parse multipart form fields without accepting any uploaded files. */
function fieldsOnly() {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { files: 0 },
  });
  return (req, res, next) => {
    upload.none()(req, res, (err) => {
      if (err) {
        return next(
          new ApiError(400, 'Could not read the request fields.', {
            code: 'INVALID_FORM',
          })
        );
      }
      next();
    });
  };
}

/** Multipart CSV upload middleware (single named field, up to 5 MB). */
function csvUpload(field) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      const isCsv =
        file.mimetype === 'text/csv' ||
        file.mimetype === 'application/csv' ||
        file.mimetype === 'application/vnd.ms-excel' ||
        file.originalname.toLowerCase().endsWith('.csv');
      if (isCsv) return cb(null, true);
      cb(
        new ApiError(400, 'Invalid file type. Upload a CSV file.', {
          code: 'INVALID_FILE_TYPE',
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
              ? `File must be ${5 * 1024 * 1024 / (1024 * 1024)} MB or smaller.`
              : 'File upload failed.',
            { code: tooLarge ? 'FILE_TOO_LARGE' : 'INVALID_FILE' }
          )
        );
      }
      next();
    });
  };
}

module.exports = { imageUpload, documentUpload, fieldsOnly, csvUpload };