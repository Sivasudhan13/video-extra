const fs = require('fs');
const ffmpeg = require('fluent-ffmpeg');
const env = require('../../config/env');

let resolvedFfmpegPath = null;
let resolvedFfprobePath = null;
let capabilitiesCache = null;

function resolveBinaries() {
  if (resolvedFfmpegPath && resolvedFfprobePath) {
    return { ffmpegPath: resolvedFfmpegPath, ffprobePath: resolvedFfprobePath };
  }

  let ffPath = env.ffmpegPath;
  if (!ffPath) {
    try {
      const staticPath = require('ffmpeg-static');
      if (staticPath && fs.existsSync(staticPath)) {
        ffPath = staticPath;
      }
    } catch (_) {
      // Fall back to system PATH
    }
  }
  resolvedFfmpegPath = ffPath || 'ffmpeg';

  let fpPath = env.ffprobePath;
  if (!fpPath) {
    try {
      const staticProbe = require('ffprobe-static');
      if (staticProbe?.path && fs.existsSync(staticProbe.path)) {
        fpPath = staticProbe.path;
      }
    } catch (_) {
      // Fall back to system PATH
    }
  }
  resolvedFfprobePath = fpPath || 'ffprobe';

  if (resolvedFfmpegPath !== 'ffmpeg') {
    ffmpeg.setFfmpegPath(resolvedFfmpegPath);
  }
  if (resolvedFfprobePath !== 'ffprobe') {
    ffmpeg.setFfprobePath(resolvedFfprobePath);
  }

  return { ffmpegPath: resolvedFfmpegPath, ffprobePath: resolvedFfprobePath };
}

resolveBinaries();

function parseTimemarkToSeconds(timemark) {
  if (!timemark || typeof timemark !== 'string') return 0;
  const parts = timemark.split(':');
  if (parts.length !== 3) return 0;
  const hours = parseFloat(parts[0]) || 0;
  const mins = parseFloat(parts[1]) || 0;
  const secs = parseFloat(parts[2]) || 0;
  return hours * 3600 + mins * 60 + secs;
}

/**
 * Executes a fluent-ffmpeg command with real progress calculation and AbortSignal cancellation.
 */
function runFfmpegCommand(configureFn, { totalDuration = 0, onProgress = null, signal = null } = {}) {
  resolveBinaries();

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(new Error('JOB_CANCELLED'));
    }

    const command = ffmpeg();
    configureFn(command);

    let settled = false;
    const cleanupAbort = () => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        command.kill('SIGKILL');
      } catch (_) {
        // Process may already have exited
      }
      cleanupAbort();
      reject(new Error('JOB_CANCELLED'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    command
      .on('progress', (progress) => {
        if (settled || !onProgress) return;
        let percent = null;
        if (typeof progress.percent === 'number' && Number.isFinite(progress.percent)) {
          percent = Math.min(99, Math.max(0, Math.round(progress.percent)));
        } else if (totalDuration > 0 && progress.timemark) {
          const currentSecs = parseTimemarkToSeconds(progress.timemark);
          percent = Math.min(99, Math.max(0, Math.round((currentSecs / totalDuration) * 100)));
        }
        if (percent !== null) {
          onProgress(percent);
        }
      })
      .on('end', () => {
        if (settled) return;
        settled = true;
        cleanupAbort();
        resolve();
      })
      .on('error', (err) => {
        if (settled) return;
        settled = true;
        cleanupAbort();
        if (signal?.aborted || /SIGKILL|killed/i.test(err.message)) {
          return reject(new Error('JOB_CANCELLED'));
        }
        reject(err);
      });

    command.run();
  });
}

async function getAvailableCapabilities() {
  if (capabilitiesCache) return capabilitiesCache;
  resolveBinaries();

  const [formats, codecs] = await Promise.all([
    new Promise((resolve) => {
      ffmpeg.getAvailableFormats((err, data) => resolve(err ? {} : data || {}));
    }),
    new Promise((resolve) => {
      ffmpeg.getAvailableCodecs((err, data) => resolve(err ? {} : data || {}));
    }),
  ]);

  const supportsMuxer = (name) => Boolean(formats[name]?.canMux);
  const supportsEncoder = (name) => Boolean(codecs[name]?.canEncode);

  const videoFormats = [];
  if (supportsMuxer('mp4')) videoFormats.push('mp4');
  if (supportsMuxer('avi')) videoFormats.push('avi');
  if (supportsMuxer('matroska')) videoFormats.push('mkv');
  if (supportsMuxer('mov')) videoFormats.push('mov');
  if (supportsMuxer('webm') && (supportsEncoder('libvpx') || supportsEncoder('libvpx-vp9'))) {
    videoFormats.push('webm');
  }

  const audioFormats = [];
  if (supportsMuxer('mp3') && supportsEncoder('libmp3lame')) audioFormats.push('mp3');
  if (supportsMuxer('wav')) audioFormats.push('wav');
  if (supportsMuxer('adts') || supportsEncoder('aac')) audioFormats.push('aac');
  if (supportsMuxer('ipod') || supportsMuxer('mp4')) audioFormats.push('m4a');
  if (supportsMuxer('flac') && supportsEncoder('flac')) audioFormats.push('flac');
  if (supportsMuxer('ogg') && (supportsEncoder('libvorbis') || supportsEncoder('libopus'))) {
    audioFormats.push('ogg');
  }

  capabilitiesCache = {
    videoFormats: videoFormats.length ? videoFormats : ['mp4'],
    audioFormats: audioFormats.length ? audioFormats : ['mp3', 'wav'],
    imageFormats: ['png', 'jpg', 'jpeg', 'webp'],
    encoders: {
      libx264: supportsEncoder('libx264'),
      libvpxVp9: supportsEncoder('libvpx-vp9'),
      libmp3lame: supportsEncoder('libmp3lame'),
      aac: supportsEncoder('aac'),
      flac: supportsEncoder('flac'),
      libopus: supportsEncoder('libopus'),
      libvorbis: supportsEncoder('libvorbis'),
    },
  };

  return capabilitiesCache;
}

module.exports = {
  ffmpeg,
  resolveBinaries,
  runFfmpegCommand,
  getAvailableCapabilities,
};
