const path = require('path');

const AUDIO_FORMAT_CONFIG = {
  mp3: { codec: 'libmp3lame', mimeType: 'audio/mpeg', ext: '.mp3', supportsBitrate: true },
  wav: { codec: 'pcm_s16le', mimeType: 'audio/wav', ext: '.wav', supportsBitrate: false },
  aac: { codec: 'aac', mimeType: 'audio/aac', ext: '.aac', supportsBitrate: true },
  m4a: { codec: 'aac', mimeType: 'audio/mp4', ext: '.m4a', supportsBitrate: true },
  flac: { codec: 'flac', mimeType: 'audio/flac', ext: '.flac', supportsBitrate: false },
  ogg: { codec: 'libvorbis', mimeType: 'audio/ogg', ext: '.ogg', supportsBitrate: true },
};

const VIDEO_FORMAT_CONFIG = {
  mp4: { mimeType: 'video/mp4', ext: '.mp4', videoCodec: 'libx264', audioCodec: 'aac' },
  avi: { mimeType: 'video/x-msvideo', ext: '.avi', videoCodec: 'libx264', audioCodec: 'libmp3lame' },
  mkv: { mimeType: 'video/x-matroska', ext: '.mkv', videoCodec: 'libx264', audioCodec: 'aac' },
  mov: { mimeType: 'video/quicktime', ext: '.mov', videoCodec: 'libx264', audioCodec: 'aac' },
  webm: { mimeType: 'video/webm', ext: '.webm', videoCodec: 'libvpx-vp9', audioCodec: 'libvorbis' },
};

function getAudioFormatConfig(format) {
  const key = (format || 'mp3').toLowerCase();
  return AUDIO_FORMAT_CONFIG[key] || AUDIO_FORMAT_CONFIG.mp3;
}

function getVideoFormatConfig(format) {
  const key = (format || 'mp4').toLowerCase();
  return VIDEO_FORMAT_CONFIG[key] || VIDEO_FORMAT_CONFIG.mp4;
}

function canStreamCopyVideo(sourceExt, targetFormat) {
  const src = (sourceExt || '').replace('.', '').toLowerCase();
  const dst = (targetFormat || 'mp4').toLowerCase();
  if (dst === 'webm') return src === 'webm';
  if (src === 'webm') return false;
  return ['mp4', 'mov', 'mkv', 'm4v'].includes(src) && ['mp4', 'mov', 'mkv'].includes(dst);
}

function buildAudioOutputOptions(format, bitrate = '192k') {
  const cfg = getAudioFormatConfig(format);
  const opts = [`-c:a ${cfg.codec}`];
  if (cfg.supportsBitrate && bitrate) {
    opts.push(`-b:a ${bitrate}`);
  }
  return opts;
}

module.exports = {
  AUDIO_FORMAT_CONFIG,
  VIDEO_FORMAT_CONFIG,
  getAudioFormatConfig,
  getVideoFormatConfig,
  canStreamCopyVideo,
  buildAudioOutputOptions,
};
