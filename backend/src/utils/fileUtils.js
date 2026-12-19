const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ensureDir = async (dirPath) => {
  await fs.promises.mkdir(dirPath, { recursive: true });
};

const safeUnlink = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn(`[FileUtils] Could not delete ${filePath}:`, err.message);
    }
  }
};

const safeRemoveDir = async (dirPath) => {
  if (!dirPath) return;
  try {
    await fs.promises.rm(dirPath, { recursive: true, force: true });
  } catch (err) {
    console.warn(`[FileUtils] Could not remove directory ${dirPath}:`, err.message);
  }
};

/**
 * Ensures resolved path stays strictly within the allowed base directory
 * to prevent path traversal attacks.
 */
const resolveSafePath = (baseDir, targetPath) => {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Unsafe file path detected');
  }
  return resolvedTarget;
};

const generateSafeFilename = (extension = '') => {
  const ext = extension.startsWith('.') ? extension.toLowerCase() : extension ? `.${extension.toLowerCase()}` : '';
  return `${crypto.randomUUID()}${ext}`;
};

const sanitizeDownloadName = (name) => {
  return path
    .basename(name || 'download')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
};

const formatDuration = (seconds) => {
  const total = Math.max(0, Number(seconds) || 0);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = (total % 60).toFixed(2).padStart(5, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${secs}`;
  }
  return `${String(mins).padStart(2, '0')}:${secs}`;
};

module.exports = {
  ensureDir,
  safeUnlink,
  safeRemoveDir,
  resolveSafePath,
  generateSafeFilename,
  sanitizeDownloadName,
  formatDuration,
};
