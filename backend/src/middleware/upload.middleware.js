const path = require('path');
const fs = require('fs');
const multer = require('multer');
const env = require('../config/env');
const { SUPPORTED_VIDEO_EXTENSIONS, SUPPORTED_VIDEO_MIMES } = require('../constants/media');
const { generateSafeFilename } = require('../utils/fileUtils');
const AppError = require('../utils/AppError');

fs.mkdirSync(env.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, env.uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, generateSafeFilename(ext));
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!SUPPORTED_VIDEO_EXTENSIONS.includes(ext)) {
    return cb(
      new AppError(
        `Unsupported file extension "${ext || 'none'}". Supported formats: ${SUPPORTED_VIDEO_EXTENSIONS.join(', ')}`,
        400,
        'UNSUPPORTED_FORMAT'
      )
    );
  }

  if (mime && !SUPPORTED_VIDEO_MIMES.includes(mime)) {
    return cb(
      new AppError(
        `Unsupported MIME type "${mime}". Please upload a valid video file.`,
        400,
        'UNSUPPORTED_MIME'
      )
    );
  }

  cb(null, true);
};

const uploadVideoMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxFileSize,
    files: 1,
  },
});

module.exports = { uploadVideoMiddleware };
