const fs = require('fs');
const path = require('path');
const { runFfmpegCommand } = require('../video/ffmpeg.service');
const { ensureDir, formatDuration } = require('../../utils/fileUtils');

/**
 * Extracts raw frames from a video using FFmpeg (single-pass for intervals, fast seek for single timestamp).
 */
async function extractRawFrames(
  videoPath,
  tempFramesDir,
  {
    mode = 'interval',
    intervalSeconds = 1,
    specificTimestamp = 0,
    startTime = 0,
    endTime = null,
    videoDuration = 0,
    onProgress = null,
    signal = null,
  } = {}
) {
  await ensureDir(tempFramesDir);

  const safeDuration = Math.max(0.1, Number(videoDuration) || 0.1);

  if (mode === 'timestamp') {
    const seek = Math.min(Math.max(0, Number(specificTimestamp) || 0), Math.max(0, safeDuration - 0.05));
    const rawFile = path.join(tempFramesDir, 'frame_00001.png');

    await runFfmpegCommand(
      (cmd) => {
        cmd
          .input(videoPath)
          .inputOptions([`-ss ${seek.toFixed(3)}`])
          .outputOptions(['-vframes 1', '-q:v 2'])
          .output(rawFile);
      },
      { totalDuration: 1, onProgress, signal }
    );

    if (!fs.existsSync(rawFile)) {
      return [];
    }

    return [
      {
        rawPath: rawFile,
        frameNumber: 1,
        timestamp: Math.round(seek * 1000) / 1000,
        timestampFormatted: formatDuration(seek),
      },
    ];
  }

  // Interval extraction
  const start = Math.max(0, Number(startTime) || 0);
  const end =
    endTime !== null && endTime !== undefined && Number(endTime) > start
      ? Math.min(Number(endTime), safeDuration)
      : safeDuration;

  const segmentDuration = Math.max(0.1, end - start);
  const interval = Math.max(0.1, Number(intervalSeconds) || 1);
  const fpsExpr = (1 / interval).toFixed(6);
  const outputPattern = path.join(tempFramesDir, 'frame_%05d.png');

  await runFfmpegCommand(
    (cmd) => {
      cmd.input(videoPath);
      if (start > 0) {
        cmd.inputOptions([`-ss ${start.toFixed(3)}`]);
      }
      const opts = [];
      if (end < safeDuration) {
        opts.push(`-t ${segmentDuration.toFixed(3)}`);
      }
      opts.push(`-vf fps=${fpsExpr}`, '-vsync vfr');
      cmd.outputOptions(opts).output(outputPattern);
    },
    { totalDuration: segmentDuration, onProgress, signal }
  );

  const files = (await fs.promises.readdir(tempFramesDir))
    .filter((f) => f.startsWith('frame_') && f.endsWith('.png'))
    .sort();

  return files.map((file, index) => {
    const ts = Math.min(end, Math.round((start + index * interval) * 1000) / 1000);
    return {
      rawPath: path.join(tempFramesDir, file),
      frameNumber: index + 1,
      timestamp: ts,
      timestampFormatted: formatDuration(ts),
    };
  });
}

module.exports = {
  extractRawFrames,
};
