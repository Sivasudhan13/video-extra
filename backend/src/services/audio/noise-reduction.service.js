const { runFfmpegCommand } = require('../video/ffmpeg.service');
const { buildAudioOutputOptions } = require('./audio-conversion.service');

const NOISE_FILTER_PRESETS = {
  low: 'highpass=f=80,afftdn=nf=-20:nt=w',
  medium: 'highpass=f=100,lowpass=f=14000,afftdn=nf=-28:nt=w',
  high: 'highpass=f=120,lowpass=f=11000,afftdn=nf=-38:nt=w',
};

async function reduceBackgroundNoise(
  inputAudioPath,
  outputAudioPath,
  {
    intensity = 'medium',
    format = 'wav',
    bitrate = '192k',
    duration = 0,
    onProgress = null,
    signal = null,
  } = {}
) {
  const filterChain = NOISE_FILTER_PRESETS[intensity] || NOISE_FILTER_PRESETS.medium;
  const audioOpts = buildAudioOutputOptions(format, bitrate);

  await runFfmpegCommand(
    (cmd) => {
      cmd
        .input(inputAudioPath)
        .audioFilters(filterChain)
        .outputOptions(audioOpts)
        .output(outputAudioPath);
    },
    { totalDuration: duration, onProgress, signal }
  );

  return outputAudioPath;
}

module.exports = {
  reduceBackgroundNoise,
  NOISE_FILTER_PRESETS,
};
