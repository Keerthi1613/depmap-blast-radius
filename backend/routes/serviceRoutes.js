const router = require('express').Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/serviceController');

router.get('/', requireAuth, ctrl.getServices);
router.get('/:id/blast-radius', requireAuth, ctrl.getImpact);
router.post('/', requireAuth, requireRole('admin'), ctrl.createService);
router.patch('/:id', requireAuth, requireRole('admin'), ctrl.updateService);
router.delete('/:id', requireAuth, requireRole('admin'), ctrl.deleteService);

module.exports = router;
