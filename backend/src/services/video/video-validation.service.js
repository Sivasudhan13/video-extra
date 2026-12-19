const path = require('path');
const env = require('../../config/env');
const { ALLOWED_FFPROBE_FORMATS } = require('../../constants/media');
const { ensureDir, generateSafeFilename } = require('../../utils/fileUtils');
const AppError = require('../../utils/AppError');
const { probeVideo } = require('./ffprobe.service');
const { runFfmpegCommand } = require('./ffmpeg.service');

/**
 * Validates actual file content, container format, video stream, and duration via FFprobe.
 */
async function validateVideoFile(filePath, fileSize) {
  if (fileSize > env.maxFileSize) {
    throw new AppError(
      `File exceeds maximum size limit of ${Math.round(env.maxFileSize / (1024 * 1024))} MB.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  let metadata;
  try {
    metadata = await probeVideo(filePath);
  } catch (err) {
    throw new AppError(
      'Unable to parse media file. The file may be corrupted or not a valid video.',
      400,
      'INVALID_MEDIA_FILE'
    );
  }

  if (!metadata.hasVideo || metadata.videoCodec === 'unknown') {
    throw new AppError(
      'No valid video stream found inside the uploaded file.',
      400,
      'MISSING_VIDEO_STREAM'
    );
  }

  const formatTokens = (metadata.formatName || '').toLowerCase().split(',');
  const allowedTokens = ALLOWED_FFPROBE_FORMATS.join(',').split(',');
  const isAllowedContainer = formatTokens.some((token) => allowedTokens.includes(token));

  if (!isAllowedContainer) {
    throw new AppError(
      `Unsupported container format "${metadata.formatName}".`,
      400,
      'UNSUPPORTED_CONTAINER'
    );
  }

  if (!metadata.duration || metadata.duration <= 0) {
    throw new AppError(
      'Video duration could not be determined or is 0 seconds.',
      400,
      'INVALID_DURATION'
    );
  }

  if (metadata.duration > env.maxVideoDuration) {
    throw new AppError(
      `Video duration (${Math.round(metadata.duration)}s) exceeds the maximum allowed limit of ${env.maxVideoDuration}s.`,
      400,
      'DURATION_LIMIT_EXCEEDED'
    );
  }

  return metadata;
}

async function generateVideoThumbnail(videoPath, duration) {
  const thumbDir = path.join(env.outputDir, 'thumbnails');
  await ensureDir(thumbDir);

  const thumbName = generateSafeFilename('.jpg');
  const thumbPath = path.join(thumbDir, thumbName);
  const seekTime = duration > 2 ? Math.min(2, duration * 0.1) : 0;

  await runFfmpegCommand((cmd) => {
    cmd
      .input(videoPath)
      .inputOptions([`-ss ${seekTime.toFixed(2)}`])
      .outputOptions(['-vframes 1', '-vf scale=640:-2', '-q:v 3'])
      .output(thumbPath);
  });

  return thumbPath;
}

module.exports = {
  validateVideoFile,
  generateVideoThumbnail,
};
