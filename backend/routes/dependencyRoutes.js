const router = require('express').Router();
const ctrl = require('../controllers/dependencyController');

router.get('/', ctrl.getDependencies);
router.post('/', ctrl.createDependency);
router.delete('/:id', ctrl.deleteDependency);

module.exports = router;