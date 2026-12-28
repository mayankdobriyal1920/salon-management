const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const inventoryProductController = require('../controllers/inventoryProductController');
const purchaseOrderController = require('../controllers/purchaseOrderController');
const purchaseOrderRoute = require('./purchaseOrders');
const supplierRoute = require('./suppliers');
const { requireAuth } = require('../middleware/auth');
const { imageUpload } = require('../utils/photoUpload');

const router = Router();

router.use('/purchase-orders', purchaseOrderRoute);
router.use('/suppliers', supplierRoute);

// T26: simple Stock In shortcut (no purchase order required).
router.post(
  '/products/:id/stock-in',
  requireAuth,
  asyncHandler(purchaseOrderController.stockIn),
);
// T26: reorder list — products at/below their reorder level.
router.get('/reorder-list', requireAuth, asyncHandler(inventoryProductController.reorderList));

// Every inventory route is tenant-scoped by the JWT's salon claim.
router.get('/products', requireAuth, asyncHandler(inventoryProductController.list));
router.get('/movements', requireAuth, asyncHandler(inventoryProductController.movements));
// T25: service stock recipes (consumed on appointment completion).
router.get('/recipes', requireAuth, asyncHandler(inventoryProductController.listRecipes));
router.post('/recipes', requireAuth, asyncHandler(inventoryProductController.createRecipe));
router.delete('/recipes/:id', requireAuth, asyncHandler(inventoryProductController.removeRecipe));
router.post(
  '/products',
  requireAuth,
  imageUpload('image'),
  asyncHandler(inventoryProductController.create)
);
router.patch(
  '/products/:id',
  requireAuth,
  imageUpload('image'),
  asyncHandler(inventoryProductController.update)
);
router.post(
  '/products/:id/adjust',
  requireAuth,
  asyncHandler(inventoryProductController.adjust)
);
// T24: quick stock count — correction records before/after/reason/worker.
router.post(
  '/products/:id/count',
  requireAuth,
  asyncHandler(inventoryProductController.count)
);
router.delete(
  '/products/:id',
  requireAuth,
  asyncHandler(inventoryProductController.remove)
);

module.exports = router;