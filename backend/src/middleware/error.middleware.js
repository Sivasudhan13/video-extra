const multer = require('multer');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const errorHandler = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        code: 'FILE_TOO_LARGE',
        message: `File exceeds maximum allowed size of ${Math.round(env.maxFileSize / (1024 * 1024))} MB.`,
      });
    }
    return res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message: err.message,
    });
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: details[0] || 'Validation failed',
      details,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_ID',
      message: 'Invalid resource identifier.',
    });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_RESOURCE',
      message: `An account with that ${field} already exists.`,
    });
  }

  const statusCode = err instanceof AppError ? err.statusCode : err.statusCode || 500;
  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';
  const message =
    statusCode === 500 && env.nodeEnv === 'production'
      ? 'An unexpected server error occurred.'
      : err.message || 'An unexpected server error occurred.';

  if (statusCode >= 500) {
    console.error('[ServerError]', err);
  }

  return res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(err.details ? { details: err.details } : {}),
  });
};

module.exports = errorHandler;
