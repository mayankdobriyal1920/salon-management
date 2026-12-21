// Cloudflare R2 (S3-compatible) object storage for staff photos.
// The bucket is publicly readable, so uploads return the plain public URL.
const {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} = require('@aws-sdk/client-s3');
const { randomUUID } = require('crypto');
const config = require('../config');
const ApiError = require('./ApiError');

// Accepted photo types and the file extension each maps to.
const ALLOWED_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

let client;

function getClient() {
  if (!config.r2.accessKeyId || !config.r2.secretAccessKey) {
    throw new ApiError(503, 'Photo storage is not configured yet.', {
      code: 'STORAGE_NOT_CONFIGURED',
    });
  }
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: config.r2.endpoint,
      credentials: {
        accessKeyId: config.r2.accessKeyId,
        secretAccessKey: config.r2.secretAccessKey,
      },
    });
  }
  return client;
}

/** True when R2 credentials are present and uploads can proceed. */
function isConfigured() {
  return Boolean(config.r2.accessKeyId && config.r2.secretAccessKey);
}

/**
 * Upload an image and return its public URL.
 * Key layout: {folder}/{salonId}/{uuid}{ext} — one folder per salon+feature.
 */
async function uploadImage({ folder, salonId, buffer, mimeType }) {
  const extension = ALLOWED_TYPES[mimeType];
  if (!extension) {
    throw new ApiError(400, 'Photo must be a JPEG, PNG or WebP image.', {
      code: 'INVALID_PHOTO_TYPE',
    });
  }
  if (!buffer || !buffer.length) {
    throw new ApiError(400, 'Photo file is empty.', { code: 'INVALID_PHOTO' });
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new ApiError(400, 'Photo must be 5 MB or smaller.', {
      code: 'PHOTO_TOO_LARGE',
    });
  }

  const key = `${folder}/${salonId}/${randomUUID()}${extension}`;
  await getClient().send(
    new PutObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      // Photos are replaced, never mutated in place; let the CDN cache them.
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return `${config.r2.publicUrl}/${key}`;
}

/**
 * Remove an object that was uploaded via `uploadImage`.
 * Best-effort: a cleanup failure never blocks a DB update/delete.
 */
async function deleteImageByUrl(url) {
  if (!url || typeof url !== 'string') return;
  const prefix = `${config.r2.publicUrl}/`;
  if (!url.startsWith(prefix)) return;
  let key;
  try {
    key = decodeURIComponent(url.slice(prefix.length));
  } catch (_err) {
    key = url.slice(prefix.length);
  }
  if (!key || key.includes('..')) return;
  if (!isConfigured()) return;
  try {
    await getClient().send(
      new DeleteObjectCommand({ Bucket: config.r2.bucket, Key: key })
    );
  } catch (err) {
    console.error('[r2] could not delete object:', key, err.message);
  }
}

module.exports = {
  isConfigured,
  uploadImage,
  deleteImageByUrl,
  MAX_PHOTO_BYTES,
};