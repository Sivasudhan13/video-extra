const fs = require('fs');
const path = require('path');
const env = require('../../config/env');
const Project = require('../../models/Project');
const OutputFile = require('../../models/OutputFile');
const ProcessingJob = require('../../models/ProcessingJob');
const { safeUnlink, safeRemoveDir } = require('../../utils/fileUtils');
const { deleteObjectFromStorage } = require('./object-storage.service');

async function deleteProjectMedia(projectId) {
  const project = await Project.findById(projectId).select(
    '+originalFilePath +thumbnailPath +storageKey +thumbnailKey'
  );
  if (project) {
    await safeUnlink(project.originalFilePath);
    await safeUnlink(project.thumbnailPath);
    await deleteObjectFromStorage(project.storageKey);
    await deleteObjectFromStorage(project.thumbnailKey);
  }

  const outputs = await OutputFile.find({ projectId }).select('+filePath +storageKey');
  for (const out of outputs) {
    await safeUnlink(out.filePath);
    await deleteObjectFromStorage(out.storageKey);
  }

  await OutputFile.deleteMany({ projectId });
  await ProcessingJob.deleteMany({ projectId });
  await Project.deleteOne({ _id: projectId });
}

async function cleanupExpiredFiles() {
  try {
    const now = new Date();
    const expiredOutputs = await OutputFile.find({
      expiresAt: { $ne: null, $lte: now },
    }).select('+filePath +storageKey');

    for (const out of expiredOutputs) {
      await safeUnlink(out.filePath);
      await deleteObjectFromStorage(out.storageKey);
    }
    if (expiredOutputs.length > 0) {
      const ids = expiredOutputs.map((o) => o._id);
      await OutputFile.deleteMany({ _id: { $in: ids } });
    }

    const expiredProjects = await Project.find({
      expiresAt: { $ne: null, $lte: now },
    }).select('_id');

    for (const proj of expiredProjects) {
      await deleteProjectMedia(proj._id);
    }

    // Clean stale temp subdirectories older than retention hours
    if (fs.existsSync(env.tempDir)) {
      const entries = await fs.promises.readdir(env.tempDir, { withFileTypes: true });
      const cutoff = Date.now() - env.fileRetentionHours * 3600 * 1000;
      for (const entry of entries) {
        if (entry.name === '.gitkeep') continue;
        const fullPath = path.join(env.tempDir, entry.name);
        const stat = await fs.promises.stat(fullPath).catch(() => null);
        if (stat && stat.mtimeMs < cutoff) {
          if (entry.isDirectory()) {
            await safeRemoveDir(fullPath);
          } else {
            await safeUnlink(fullPath);
          }
        }
      }
    }
  } catch (err) {
    console.error('[Cleanup] Error during expired file cleanup:', err.message);
  }
}

let cleanupTimer = null;

function startCleanupScheduler() {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(cleanupExpiredFiles, 60 * 60 * 1000); // Run hourly
  if (cleanupTimer.unref) cleanupTimer.unref();
}

module.exports = {
  deleteProjectMedia,
  cleanupExpiredFiles,
  startCleanupScheduler,
};
