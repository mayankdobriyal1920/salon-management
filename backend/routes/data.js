const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const dataController = require('../controllers/dataController');
const { requireAuth } = require('../middleware/auth');
const { csvUpload } = require('../utils/photoUpload');

const router = Router();

// T31: data import/export for services, customers, inventory products.
// Import uses multipart upload (CSV file). Export returns CSV as download.

// Sample CSV template download
router.get('/sample', requireAuth, asyncHandler(dataController.getSampleCsv));

// Preview import (dry run) — returns valid/invalid/duplicate rows without
// modifying data
router.post(
  '/import/preview',
  requireAuth,
  csvUpload('file'),
  asyncHandler(dataController.previewImport),
);

// Confirm and apply a previously previewed import
router.post('/import/confirm', requireAuth, asyncHandler(dataController.confirmImport));

// Export data as CSV download
router.get('/export', requireAuth, asyncHandler(dataController.exportData));

module.exports = router;