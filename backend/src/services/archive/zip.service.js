const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

function getZipFolderForCategory(category) {
  switch (category) {
    case 'frame_image':
      return 'frames';
    case 'processed_audio':
    case 'original_audio':
    case 'isolated_vocals':
    case 'instrumental_track':
      return 'audio';
    case 'processed_video':
      return 'video';
    default:
      return 'files';
  }
}

/**
 * Streams a ZIP archive directly to an HTTP response without buffering in memory.
 */
function streamFilesAsZipToResponse(res, files, { zipFilename = 'export.zip', compressionLevel = 6 } = {}) {
  return new Promise((resolve, reject) => {
    const level = Math.min(9, Math.max(0, parseInt(compressionLevel, 10) || 6));
    const archive = archiver('zip', { zlib: { level } });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);

    archive.on('error', (err) => {
      reject(err);
    });

    res.on('close', () => {
      resolve();
    });

    archive.on('end', () => {
      resolve();
    });

    archive.pipe(res);

    const usedNames = new Set();
    for (const file of files) {
      if (!file.filePath || !fs.existsSync(file.filePath)) continue;
      const folder = getZipFolderForCategory(file.category);
      let entryName = `${folder}/${file.fileName}`;
      if (usedNames.has(entryName)) {
        const ext = path.extname(file.fileName);
        const base = path.basename(file.fileName, ext);
        entryName = `${folder}/${base}_${Date.now()}${ext}`;
      }
      usedNames.add(entryName);
      archive.file(file.filePath, { name: entryName });
    }

    archive.finalize();
  });
}

/**
 * Creates a ZIP archive on disk using streaming.
 */
function createZipArchiveFile(files, destZipPath, { compressionLevel = 6, onProgress = null } = {}) {
  return new Promise((resolve, reject) => {
    const level = Math.min(9, Math.max(0, parseInt(compressionLevel, 10) || 6));
    const output = fs.createWriteStream(destZipPath);
    const archive = archiver('zip', { zlib: { level } });

    output.on('close', () => {
      resolve({
        filePath: destZipPath,
        fileSize: archive.pointer(),
      });
    });

    archive.on('error', (err) => reject(err));
    output.on('error', (err) => reject(err));

    archive.on('progress', (data) => {
      if (onProgress && data.entries.total > 0) {
        const pct = Math.min(99, Math.round((data.entries.processed / data.entries.total) * 100));
        onProgress(pct);
      }
    });

    archive.pipe(output);

    const usedNames = new Set();
    for (const file of files) {
      if (!file.filePath || !fs.existsSync(file.filePath)) continue;
      const folder = getZipFolderForCategory(file.category);
      let entryName = `${folder}/${file.fileName}`;
      if (usedNames.has(entryName)) {
        const ext = path.extname(file.fileName);
        const base = path.basename(file.fileName, ext);
        entryName = `${folder}/${base}_${Date.now()}${ext}`;
      }
      usedNames.add(entryName);
      archive.file(file.filePath, { name: entryName });
    }

    archive.finalize();
  });
}

module.exports = {
  streamFilesAsZipToResponse,
  createZipArchiveFile,
};
