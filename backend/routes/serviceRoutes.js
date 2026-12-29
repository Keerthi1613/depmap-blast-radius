const router = require('express').Router();
const ctrl = require('../controllers/serviceController');

router.get('/', ctrl.getServices);
router.post('/', ctrl.createService);
router.put('/:id', ctrl.updateService);
router.delete('/:id', ctrl.deleteService);
router.get('/:id/impact', ctrl.getImpact);

module.exports = router;