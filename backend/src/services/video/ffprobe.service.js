const { ffmpeg, resolveBinaries } = require('./ffmpeg.service');

function parseFrameRate(rateStr) {
  if (!rateStr || rateStr === '0/0') return 0;
  const parts = String(rateStr).split('/');
  if (parts.length === 2) {
    const num = parseFloat(parts[0]);
    const den = parseFloat(parts[1]);
    if (den > 0) return Math.round((num / den) * 100) / 100;
  }
  const parsed = parseFloat(rateStr);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}

function getResolutionLabel(width, height) {
  if (!width || !height) return 'Unknown';
  const maxDim = Math.max(width, height);
  const minDim = Math.min(width, height);
  if (minDim >= 2160 || maxDim >= 3840) return `4K (${width}x${height})`;
  if (minDim >= 1440) return `1440p (${width}x${height})`;
  if (minDim >= 1080) return `1080p (${width}x${height})`;
  if (minDim >= 720) return `720p (${width}x${height})`;
  if (minDim >= 480) return `480p (${width}x${height})`;
  return `${width}x${height}`;
}

async function probeVideo(filePath) {
  resolveBinaries();

  const data = await new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      resolve(metadata);
    });
  });

  const streams = Array.isArray(data.streams) ? data.streams : [];
  const format = data.format || {};

  const videoStream = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  const duration = parseFloat(format.duration) || parseFloat(videoStream?.duration) || 0;
  const width = videoStream?.width || 0;
  const height = videoStream?.height || 0;

  return {
    formatName: format.format_name || 'unknown',
    duration: Math.round(duration * 100) / 100,
    fileSize: parseInt(format.size, 10) || 0,
    bitRate: parseInt(format.bit_rate, 10) || 0,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    videoCodec: videoStream?.codec_name || 'unknown',
    audioCodec: audioStream?.codec_name || 'none',
    audioChannels: audioStream?.channels || 0,
    audioSampleRate: parseInt(audioStream?.sample_rate, 10) || 0,
    frameRate: parseFrameRate(videoStream?.avg_frame_rate || videoStream?.r_frame_rate),
    resolution: {
      width,
      height,
      label: getResolutionLabel(width, height),
    },
  };
}

module.exports = {
  probeVideo,
};
