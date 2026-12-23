const express = require('express');
const audioController = require('../controllers/audio.controller');
const { protect } = require('../middleware/auth.middleware');
const validateRequest = require('../middleware/validate.middleware');
const { audioProcessValidator, adjustVolumeValidator } = require('../validators/processing.validator');

const router = express.Router();

router.use(protect);

router.get('/capabilities', audioController.getAudioCapabilities);
router.post('/process', audioProcessValidator, validateRequest, audioController.processAudio);
router.post('/adjust-volume', adjustVolumeValidator, validateRequest, audioController.adjustAudioVolume);
router.get('/:jobId/status', audioController.getAudioJobStatus);
router.get('/:jobId/results', audioController.getAudioJobResults);

module.exports = router;
