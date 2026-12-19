const express = require('express');
const jobController = require('../controllers/job.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/', jobController.listJobs);
router.get('/:id', jobController.getJobById);
router.post('/:id/cancel', jobController.cancelJob);

module.exports = router;
