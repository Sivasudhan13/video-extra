const SUPPORTED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.avi',
  '.mkv',
  '.mov',
  '.webm',
  '.mpeg',
  '.mpg',
  '.m4v',
  '.3gp',
  '.wmv',
  '.flv',
];

const SUPPORTED_VIDEO_MIMES = [
  'video/mp4',
  'video/x-msvideo',
  'video/avi',
  'video/x-matroska',
  'video/quicktime',
  'video/webm',
  'video/mpeg',
  'video/x-m4v',
  'video/3gpp',
  'video/x-ms-wmv',
  'video/x-flv',
  'application/octet-stream', // Some browsers send octet-stream for mkv/flv; FFprobe validates actual content
];

const ALLOWED_FFPROBE_FORMATS = [
  'mov,mp4,m4a,3gp,3g2,mj2',
  'avi',
  'matroska,webm',
  'mpeg',
  'mpegvideo',
  'asf',
  'flv',
];

const JOB_STATUS = {
  QUEUED: 'queued',
  ANALYZING: 'analyzing',
  PROCESSING: 'processing',
  FINALIZING: 'finalizing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
};

const OPERATION_TYPES = {
  AUDIO_PROCESS: 'audio_process',
  FRAME_EXTRACT: 'frame_extract',
  EXPORT_BUNDLE: 'export_bundle',
};

const AUDIO_OPERATIONS = {
  REMOVE_NOISE: 'remove_noise',
  REMOVE_VOCALS: 'remove_vocals',
  KEEP_VOCALS_ONLY: 'keep_vocals_only',
  REMOVE_BACKGROUND_MUSIC: 'remove_background_music',
  EXTRACT_ORIGINAL_AUDIO: 'extract_original_audio',
  REMOVE_ALL_AUDIO: 'remove_all_audio',
};

const IMAGE_FORMATS = ['png', 'jpg', 'jpeg', 'webp'];
const AUDIO_FORMATS = ['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg'];
const VIDEO_FORMATS = ['mp4', 'avi', 'mkv', 'mov', 'webm'];

module.exports = {
  SUPPORTED_VIDEO_EXTENSIONS,
  SUPPORTED_VIDEO_MIMES,
  ALLOWED_FFPROBE_FORMATS,
  JOB_STATUS,
  OPERATION_TYPES,
  AUDIO_OPERATIONS,
  IMAGE_FORMATS,
  AUDIO_FORMATS,
  VIDEO_FORMATS,
};
