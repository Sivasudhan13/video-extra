const { body } = require('express-validator');
const {
  AUDIO_OPERATIONS,
  IMAGE_FORMATS,
  AUDIO_FORMATS,
  VIDEO_FORMATS,
} = require('../constants/media');

const audioProcessValidator = [
  body('projectId').isMongoId().withMessage('Valid projectId is required.'),
  body('operations')
    .isArray({ min: 1 })
    .withMessage('Select at least one audio processing operation.'),
  body('operations.*')
    .isIn(Object.values(AUDIO_OPERATIONS))
    .withMessage('Invalid audio processing operation selected.'),
  body('noiseIntensity')
    .optional()
    .isIn(['low', 'medium', 'high'])
    .withMessage('Noise intensity must be low, medium, or high.'),
  body('outputVideoFormat')
    .optional()
    .isIn(VIDEO_FORMATS)
    .withMessage('Unsupported output video format.'),
  body('outputAudioFormat')
    .optional()
    .isIn(AUDIO_FORMATS)
    .withMessage('Unsupported output audio format.'),
  body('audioBitrate')
    .optional()
    .isIn(['96k', '128k', '192k', '256k', '320k'])
    .withMessage('Invalid audio bitrate.'),
];

const frameExtractValidator = [
  body('projectId').isMongoId().withMessage('Valid projectId is required.'),
  body('mode')
    .optional()
    .isIn(['interval', 'timestamp'])
    .withMessage('Extraction mode must be interval or timestamp.'),
  body('intervalSeconds')
    .optional()
    .isFloat({ min: 0.1, max: 3600 })
    .withMessage('Interval must be between 0.1 and 3600 seconds.'),
  body('specificTimestamp')
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage('Timestamp must be 0 or greater.'),
  body('startTime')
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage('Start time must be 0 or greater.'),
  body('endTime')
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage('End time must be 0 or greater.'),
  body('imageFormat')
    .optional()
    .isIn(IMAGE_FORMATS)
    .withMessage('Unsupported image format.'),
  body('quality')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Image quality must be between 1 and 100.'),
  body('resolutionPreset')
    .optional()
    .isIn(['original', '1080p', '720p', 'custom'])
    .withMessage('Invalid resolution preset.'),
];

const exportCreateValidator = [
  body('projectId').isMongoId().withMessage('Valid projectId is required.'),
  body('fileIds')
    .isArray({ min: 1 })
    .withMessage('At least one file must be selected for export.'),
  body('fileIds.*').isMongoId().withMessage('Invalid file ID in selection.'),
  body('zipCompressionLevel')
    .optional()
    .isInt({ min: 0, max: 9 })
    .withMessage('ZIP compression level must be between 0 and 9.'),
];

const adjustVolumeValidator = [
  body('fileId').isMongoId().withMessage('Valid fileId is required.'),
  body('volume')
    .isFloat({ min: 0, max: 2 })
    .withMessage('Volume multiplier must be between 0 and 2.'),
];

module.exports = {
  audioProcessValidator,
  frameExtractValidator,
  exportCreateValidator,
  adjustVolumeValidator,
};
