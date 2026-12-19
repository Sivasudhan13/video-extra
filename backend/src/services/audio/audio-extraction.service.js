const path = require('path');
const { runFfmpegCommand } = require('../video/ffmpeg.service');
const {
  buildAudioOutputOptions,
  getVideoFormatConfig,
  canStreamCopyVideo,
} = require('./audio-conversion.service');

async function extractOriginalAudio(
  videoPath,
  outputPath,
  { format = 'wav', bitrate = '192k', duration = 0, onProgress = null, signal = null } = {}
) {
  const audioOpts = buildAudioOutputOptions(format, bitrate);

  await runFfmpegCommand(
    (cmd) => {
      cmd
        .input(videoPath)
        .noVideo()
        .outputOptions(audioOpts)
        .output(outputPath);
    },
    { totalDuration: duration, onProgress, signal }
  );

  return outputPath;
}

async function muteVideo(
  videoPath,
  outputPath,
  {
    outputVideoFormat = 'mp4',
    preserveQuality = true,
    duration = 0,
    onProgress = null,
    signal = null,
  } = {}
) {
  const sourceExt = path.extname(videoPath);
  const videoCfg = getVideoFormatConfig(outputVideoFormat);
  const useCopy = preserveQuality && canStreamCopyVideo(sourceExt, outputVideoFormat);

  await runFfmpegCommand(
    (cmd) => {
      cmd.input(videoPath).noAudio();
      if (useCopy) {
        cmd.outputOptions(['-c:v copy']);
      } else {
        cmd.outputOptions([`-c:v ${videoCfg.videoCodec}`, '-preset fast', '-crf 20']);
      }
      if (outputVideoFormat === 'mp4') {
        cmd.outputOptions(['-movflags +faststart']);
      }
      cmd.output(outputPath);
    },
    { totalDuration: duration, onProgress, signal }
  );

  return outputPath;
}

async function recombineVideoAudio(
  videoPath,
  audioPath,
  outputPath,
  {
    outputVideoFormat = 'mp4',
    preserveQuality = true,
    audioBitrate = '192k',
    duration = 0,
    onProgress = null,
    signal = null,
  } = {}
) {
  const sourceExt = path.extname(videoPath);
  const videoCfg = getVideoFormatConfig(outputVideoFormat);
  const useCopy = preserveQuality && canStreamCopyVideo(sourceExt, outputVideoFormat);

  await runFfmpegCommand(
    (cmd) => {
      cmd.input(videoPath).input(audioPath);

      const opts = ['-map 0:v:0', '-map 1:a:0'];
      if (useCopy) {
        opts.push('-c:v copy');
      } else {
        opts.push(`-c:v ${videoCfg.videoCodec}`, '-preset fast', '-crf 20');
      }

      opts.push(`-c:a ${videoCfg.audioCodec}`, `-b:a ${audioBitrate || '192k'}`, '-shortest');

      if (outputVideoFormat === 'mp4') {
        opts.push('-movflags +faststart');
      }

      cmd.outputOptions(opts).output(outputPath);
    },
    { totalDuration: duration, onProgress, signal }
  );

  return outputPath;
}

module.exports = {
  extractOriginalAudio,
  muteVideo,
  recombineVideoAudio,
};
