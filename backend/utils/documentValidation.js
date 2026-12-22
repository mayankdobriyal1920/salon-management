// Validation for /api/v1/documents (multipart/form-data, scalar fields as strings).
const { fail } = require('./servicesValidation');

const FILE_TYPE_BY_MIME = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'doc',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xls',
  'text/plain': 'txt',
  'text/csv': 'txt',
  'image/jpeg': 'img',
  'image/png': 'img',
  'image/webp': 'img',
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

function has(body, key) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

/** Validate document metadata. For create, `file` must be present. */
function validateDocument(body = {}, file = null) {
  const fieldErrors = {};
  const patch = {};

  if (has(body, 'name') || !file) {
    patch.name = str(body, 'name');
    if (!patch.name || patch.name.length > 200) {
      fieldErrors.name = 'Enter a document name (up to 200 characters).';
    }
  }
  if (has(body, 'category') || !file) {
    patch.category = str(body, 'category') || 'Contracts';
    if (patch.category.length > 60) fieldErrors.category = 'Category name is too long.';
  }
  if (has(body, 'person') || !file) {
    patch.person = str(body, 'person') || 'Business';
    if (patch.person.length > 120) fieldErrors.person = 'Related-to name is too long.';
  }
  if (has(body, 'folderId')) {
    const raw = str(body, 'folderId');
    patch.folderId = raw === '' ? null : Number(raw);
    if (patch.folderId !== null && (!Number.isInteger(patch.folderId) || patch.folderId <= 0)) {
      fieldErrors.folderId = 'Invalid folder.';
    }
  }
  if (has(body, 'staffId')) {
    const raw = str(body, 'staffId');
    patch.staffId = raw === '' ? null : Number(raw);
    if (patch.staffId !== null && (!Number.isInteger(patch.staffId) || patch.staffId <= 0)) {
      fieldErrors.staffId = 'Invalid staff member.';
    }
  }
  if (has(body, 'expiryDate')) {
    const raw = str(body, 'expiryDate');
    patch.expiryDate = raw === '' ? null : raw;
    if (patch.expiryDate && !DATE_RE.test(patch.expiryDate)) {
      fieldErrors.expiryDate = 'Enter a valid expiry date.';
    }
  }
  if (file) {
    patch.fileType = FILE_TYPE_BY_MIME[file.mimetype] ?? 'pdf';
    patch.mimeType = file.mimetype;
    patch.sizeBytes = file.size;
    if (!patch.name) patch.name = file.originalname || 'Document';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

function validateFolder(body = {}) {
  const name = str(body, 'name');
  if (!name || name.length > 60) {
    fail({ name: 'Enter a folder name (1–60 characters).' });
  }
  return { name };
}

module.exports = { validateDocument, validateFolder, FILE_TYPE_BY_MIME };
