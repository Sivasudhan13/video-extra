const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const resolveDir = (dirValue, fallback) => {
  const target = dirValue || fallback;
  return path.isAbsolute(target) ? target : path.resolve(__dirname, '../..', target);
};

module.exports = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/video_processing_studio',
  jwtSecret: process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production_32_chars',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_in_production_32_chars',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  uploadDir: resolveDir(process.env.UPLOAD_DIR, './uploads'),
  tempDir: resolveDir(process.env.TEMP_DIR, './temp'),
  outputDir: resolveDir(process.env.OUTPUT_DIR, './outputs'),
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 500 * 1024 * 1024, // 500MB
  maxVideoDuration: parseInt(process.env.MAX_VIDEO_DURATION, 10) || 3600, // 1 hour
  ffmpegPath: process.env.FFMPEG_PATH || '',
  ffprobePath: process.env.FFPROBE_PATH || '',
  vocalSeparation: {
    provider: (process.env.VOCAL_SEPARATION_PROVIDER || 'local_dsp').toLowerCase(),
    apiKey: process.env.VOCAL_SEPARATION_API_KEY || '',
    apiUrl: process.env.VOCAL_SEPARATION_API_URL || '',
  },
  maxConcurrentJobs: Math.max(1, parseInt(process.env.MAX_CONCURRENT_JOBS, 10) || 2),
  fileRetentionHours: Math.max(1, parseInt(process.env.FILE_RETENTION_HOURS, 10) || 24),
  storage: {
    provider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(), // 'local' | 's3'
    bucket: process.env.S3_BUCKET || 'video-processing-studio',
    region: process.env.AWS_REGION || 'auto',
    endpoint: process.env.AWS_ENDPOINT_URL_S3 || '',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
};
