const fs = require('fs');
const sharp = require('sharp');

const IMAGE_MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function getTargetDimensions(resolutionPreset, maxWidth, maxHeight) {
  switch (resolutionPreset) {
    case '1080p':
      return { width: 1920, height: 1080 };
    case '720p':
      return { width: 1280, height: 720 };
    case 'custom':
      return {
        width: maxWidth ? parseInt(maxWidth, 10) : null,
        height: maxHeight ? parseInt(maxHeight, 10) : null,
      };
    case 'original':
    default:
      return { width: null, height: null };
  }
}

async function processAndCompressImage(
  inputPath,
  outputPath,
  {
    format = 'jpg',
    quality = 85,
    resolutionPreset = 'original',
    maxWidth = null,
    maxHeight = null,
    compress = true,
  } = {}
) {
  const fmt = (format || 'jpg').toLowerCase();
  const q = Math.min(100, Math.max(1, parseInt(quality, 10) || 85));
  const originalStats = await fs.promises.stat(inputPath);

  let pipeline = sharp(inputPath);
  const { width, height } = getTargetDimensions(resolutionPreset, maxWidth, maxHeight);

  if (width || height) {
    pipeline = pipeline.resize({
      width: width || undefined,
      height: height || undefined,
      fit: 'inside',
      withoutEnlargement: true,
    });
  }

  if (fmt === 'png') {
    const compressionLevel = compress ? Math.round((100 - q) * 0.09) : 0;
    pipeline = pipeline.png({
      compressionLevel: Math.min(9, Math.max(0, compressionLevel)),
      palette: compress && q < 80,
    });
  } else if (fmt === 'webp') {
    pipeline = pipeline.webp({ quality: compress ? q : 100 });
  } else {
    pipeline = pipeline.jpeg({
      quality: compress ? q : 100,
      mozjpeg: compress,
    });
  }

  const info = await pipeline.toFile(outputPath);
  const compressionPercentage =
    originalStats.size > 0
      ? Math.max(0, Math.round(((originalStats.size - info.size) / originalStats.size) * 100))
      : 0;

  return {
    outputPath,
    fileSize: info.size,
    width: info.width,
    height: info.height,
    format: fmt,
    mimeType: IMAGE_MIME_TYPES[fmt] || 'image/jpeg',
    compressionPercentage,
  };
}

module.exports = {
  processAndCompressImage,
  IMAGE_MIME_TYPES,
};
