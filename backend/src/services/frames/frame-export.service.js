const path = require('path');
const { ensureDir, sanitizeDownloadName, generateSafeFilename } = require('../../utils/fileUtils');
const { processAndCompressImage } = require('./image-compression.service');

async function exportExtractedFrames(
  rawFrames,
  outputDir,
  {
    imageFormat = 'jpg',
    quality = 85,
    resolutionPreset = 'original',
    maxWidth = null,
    maxHeight = null,
    compress = true,
    filenamePrefix = 'frame',
    startNumber = 1,
    onProgress = null,
    signal = null,
  } = {}
) {
  await ensureDir(outputDir);

  const safePrefix = sanitizeDownloadName(filenamePrefix || 'frame');
  const fmt = (imageFormat || 'jpg').toLowerCase();
  const results = [];

  for (let i = 0; i < rawFrames.length; i += 1) {
    if (signal?.aborted) {
      throw new Error('JOB_CANCELLED');
    }

    const frame = rawFrames[i];
    const displayNum = startNumber + i;
    const paddedNum = String(displayNum).padStart(4, '0');
    const displayName = `${safePrefix}_${paddedNum}.${fmt}`;
    const diskName = generateSafeFilename(`.${fmt}`);
    const outPath = path.join(outputDir, diskName);

    const processed = await processAndCompressImage(frame.rawPath, outPath, {
      format: fmt,
      quality,
      resolutionPreset,
      maxWidth,
      maxHeight,
      compress,
    });

    results.push({
      fileName: displayName,
      filePath: processed.outputPath,
      format: processed.format,
      fileSize: processed.fileSize,
      mimeType: processed.mimeType,
      metadata: {
        frameNumber: displayNum,
        timestamp: frame.timestamp,
        timestampFormatted: frame.timestampFormatted,
        width: processed.width,
        height: processed.height,
        compressionPercentage: processed.compressionPercentage,
      },
    });

    if (onProgress && rawFrames.length > 0) {
      const pct = Math.min(99, Math.round(((i + 1) / rawFrames.length) * 100));
      onProgress(pct);
    }
  }

  return results;
}

module.exports = {
  exportExtractedFrames,
};
