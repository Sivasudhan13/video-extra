const fs = require('fs');
const Project = require('../models/Project');
const ProcessingJob = require('../models/ProcessingJob');
const OutputFile = require('../models/OutputFile');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { OPERATION_TYPES, JOB_STATUS } = require('../constants/media');
const { resolveSafePath, safeUnlink } = require('../utils/fileUtils');
const { getAvailableCapabilities } = require('../services/video/ffmpeg.service');
const jobQueue = require('../services/processing/job-queue.service');
const {
  isS3Enabled,
  getObjectReadStream,
  deleteObjectFromStorage,
} = require('../services/storage/object-storage.service');

exports.getExportCapabilities = async (req, res, next) => {
  try {
    const capabilities = await getAvailableCapabilities();
    res.json({ success: true, capabilities });
  } catch (err) {
    next(err);
  }
};

exports.createExport = async (req, res, next) => {
  try {
    const { projectId, fileIds, zipCompressionLevel = 6, archiveName = '' } = req.body;

    const project = await Project.findOne({ _id: projectId, userId: req.user._id });
    if (!project) {
      return next(new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND'));
    }

    const job = await ProcessingJob.create({
      userId: req.user._id,
      projectId: project._id,
      operationType: OPERATION_TYPES.EXPORT_BUNDLE,
      processingOptions: {
        fileIds,
        zipCompressionLevel,
        archiveName,
      },
      status: JOB_STATUS.QUEUED,
      progress: 0,
      statusMessage: 'Queued for export archive creation',
    });

    jobQueue.enqueue(job._id);

    res.status(202).json({
      success: true,
      exportJobId: job._id,
      job,
    });
  } catch (err) {
    next(err);
  }
};

exports.getExportStatus = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).populate('outputFiles');

    if (!job) {
      return next(new AppError('Export job not found.', 404, 'NOT_FOUND'));
    }

    res.json({ success: true, job });
  } catch (err) {
    next(err);
  }
};

exports.downloadExportOrFile = async (req, res, next) => {
  try {
    // Supports either an OutputFile ID or an Export ProcessingJob ID
    let outputFile = await OutputFile.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).select('+filePath +storageKey');

    if (!outputFile) {
      const job = await ProcessingJob.findOne({
        _id: req.params.id,
        userId: req.user._id,
      });
      if (job && job.outputFiles?.length) {
        outputFile = await OutputFile.findOne({
          _id: job.outputFiles[0],
          userId: req.user._id,
        }).select('+filePath +storageKey');
      }
    }

    if (!outputFile) {
      return next(new AppError('File not found or access denied.', 404, 'FILE_NOT_FOUND'));
    }

    const inline = req.query.inline === '1';
    res.setHeader('Content-Type', outputFile.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename="${outputFile.fileName}"`
    );
    res.setHeader('Content-Length', outputFile.fileSize);

    const safePath = resolveSafePath(env.outputDir, outputFile.filePath);
    if (!fs.existsSync(safePath)) {
      if (isS3Enabled() && outputFile.storageKey) {
        const s3Obj = await getObjectReadStream(outputFile.storageKey);
        return s3Obj.stream.pipe(res);
      }
      return next(new AppError('File is no longer available on disk.', 404, 'FILE_EXPIRED'));
    }

    fs.createReadStream(safePath).pipe(res);
  } catch (err) {
    next(err);
  }
};

exports.deleteOutputFiles = async (req, res, next) => {
  try {
    const { fileIds } = req.body;
    if (!Array.isArray(fileIds) || !fileIds.length) {
      return next(new AppError('Provide fileIds to delete.', 400, 'NO_FILES_SELECTED'));
    }

    const files = await OutputFile.find({
      _id: { $in: fileIds },
      userId: req.user._id,
    }).select('+filePath +storageKey');

    for (const file of files) {
      await safeUnlink(file.filePath);
      await deleteObjectFromStorage(file.storageKey);
    }

    await OutputFile.deleteMany({
      _id: { $in: files.map((f) => f._id) },
      userId: req.user._id,
    });

    res.json({
      success: true,
      deletedCount: files.length,
    });
  } catch (err) {
    next(err);
  }
};
