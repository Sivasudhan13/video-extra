const express = require('express');
const framesController = require('../controllers/frames.controller');
const { protect } = require('../middleware/auth.middleware');
const validateRequest = require('../middleware/validate.middleware');
const { frameExtractValidator } = require('../validators/processing.validator');

const router = express.Router();

router.use(protect);

router.post('/extract', frameExtractValidator, validateRequest, framesController.extractFrames);
router.get('/:jobId/status', framesController.getFrameJobStatus);
router.get('/:jobId/results', framesController.getFrameJobResults);
router.post('/download-selected', framesController.downloadSelectedFrames);

module.exports = router;
