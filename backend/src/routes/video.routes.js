const express = require('express');
const videoController = require('../controllers/video.controller');
const { protect } = require('../middleware/auth.middleware');
const { uploadVideoMiddleware } = require('../middleware/upload.middleware');

const router = express.Router();

router.use(protect);

router.post('/upload', uploadVideoMiddleware.single('video'), videoController.uploadVideo);
router.get('/:id', videoController.getVideoProject);
router.delete('/:id', videoController.deleteVideo);
router.get('/:id/metadata', videoController.getVideoMetadata);
router.get('/:id/stream', videoController.streamVideo);
router.get('/:id/thumbnail', videoController.getVideoThumbnail);

module.exports = router;
