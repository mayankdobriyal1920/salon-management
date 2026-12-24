const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const appointmentController = require('../controllers/appointmentController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Customer lookup by phone + resources (used by the appointment form).
router.get('/customer', requireAuth, asyncHandler(appointmentController.lookupCustomer));
router.get('/resources', requireAuth, asyncHandler(appointmentController.listResources));

router.get('/', requireAuth, asyncHandler(appointmentController.list));
router.get('/queue', requireAuth, asyncHandler(appointmentController.queue));
router.get('/eligible-services', requireAuth, asyncHandler(appointmentController.listEligibleServices));
router.post('/', requireAuth, asyncHandler(appointmentController.create));
router.post('/repeat', requireAuth, asyncHandler(appointmentController.repeat));
router.post('/customers/merge', requireAuth, asyncHandler(appointmentController.mergeCustomers));
router.patch('/:id/status', requireAuth, asyncHandler(appointmentController.updateStatus));
router.patch('/:id', requireAuth, asyncHandler(appointmentController.update));
router.delete('/:id', requireAuth, asyncHandler(appointmentController.remove));

module.exports = router;