const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const customerController = require('../controllers/customerController');
const customerDuesController = require('../controllers/customerDuesController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, asyncHandler(customerController.list));
// Registered before '/:id' so 'dues' is never parsed as a customer id.
router.get('/dues', requireAuth, asyncHandler(customerDuesController.duesList));
router.get('/:id', requireAuth, asyncHandler(customerController.detail));
router.patch('/:id', requireAuth, asyncHandler(customerController.update));
router.get('/:id/dues', requireAuth, asyncHandler(customerDuesController.summary));
router.post('/:id/advance', requireAuth, asyncHandler(customerDuesController.recordAdvance));
router.post('/:id/payments', requireAuth, asyncHandler(customerDuesController.recordCustomerPayment));
router.delete('/:id', requireAuth, asyncHandler(customerController.remove));

module.exports = router;