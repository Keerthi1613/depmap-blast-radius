const router = require('express').Router();
const ctrl = require('../controllers/noticeController');

router.get('/', ctrl.getNotices);
router.post('/', ctrl.createNotice);

module.exports = router;