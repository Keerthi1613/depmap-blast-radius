const router = require('express').Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/noticeController');

router.get('/', requireAuth, ctrl.getNotices);
router.post('/', requireAuth, requireRole('admin'), ctrl.createNotice);

module.exports = router;
