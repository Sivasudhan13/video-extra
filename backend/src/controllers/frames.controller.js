const Project = require('../models/Project');
const ProcessingJob = require('../models/ProcessingJob');
const OutputFile = require('../models/OutputFile');
const AppError = require('../utils/AppError');
const { OPERATION_TYPES, JOB_STATUS } = require('../constants/media');
const jobQueue = require('../services/processing/job-queue.service');
const { streamFilesAsZipToResponse } = require('../services/archive/zip.service');

exports.extractFrames = async (req, res, next) => {
  try {
    const {
      projectId,
      mode = 'interval',
      intervalSeconds = 1,
      specificTimestamp = 0,
      startTime = 0,
      endTime = null,
      imageFormat = 'jpg',
      quality = 85,
      resolutionPreset = 'original',
      maxWidth = null,
      maxHeight = null,
      compress = true,
      filenamePrefix = 'frame',
      startNumber = 1,
    } = req.body;

    const project = await Project.findOne({ _id: projectId, userId: req.user._id });
    if (!project) {
      return next(new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND'));
    }

    if (mode === 'interval' && endTime !== null && Number(endTime) <= Number(startTime)) {
      return next(new AppError('End time must be greater than start time.', 400, 'INVALID_TIME_RANGE'));
    }

    if (mode === 'timestamp' && Number(specificTimestamp) > project.duration) {
      return next(
        new AppError(
          `Timestamp (${specificTimestamp}s) exceeds video duration (${project.duration}s).`,
          400,
          'TIMESTAMP_OUT_OF_RANGE'
        )
      );
    }

    const job = await ProcessingJob.create({
      userId: req.user._id,
      projectId: project._id,
      operationType: OPERATION_TYPES.FRAME_EXTRACT,
      processingOptions: {
        mode,
        intervalSeconds: Number(intervalSeconds),
        specificTimestamp: Number(specificTimestamp),
        startTime: Number(startTime),
        endTime: endTime !== null ? Number(endTime) : null,
        imageFormat,
        quality: Number(quality),
        resolutionPreset,
        maxWidth: maxWidth ? Number(maxWidth) : null,
        maxHeight: maxHeight ? Number(maxHeight) : null,
        compress: Boolean(compress),
        filenamePrefix,
        startNumber: Number(startNumber) || 1,
      },
      status: JOB_STATUS.QUEUED,
      progress: 0,
      statusMessage: 'Queued for frame extraction',
    });

    jobQueue.enqueue(job._id);

    res.status(202).json({
      success: true,
      job,
    });
  } catch (err) {
    next(err);
  }
};

exports.getFrameJobStatus = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.jobId,
      userId: req.user._id,
    });
    if (!job) {
      return next(new AppError('Frame extraction job not found.', 404, 'JOB_NOT_FOUND'));
    }
    res.json({ success: true, job });
  } catch (err) {
    next(err);
  }
};

exports.getFrameJobResults = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.jobId,
      userId: req.user._id,
    });
    if (!job) {
      return next(new AppError('Frame extraction job not found.', 404, 'JOB_NOT_FOUND'));
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 36));
    const skip = (page - 1) * limit;

    const filter = {
      jobId: job._id,
      userId: req.user._id,
      category: 'frame_image',
    };

    const [frames, total] = await Promise.all([
      OutputFile.find(filter).sort({ 'metadata.frameNumber': 1 }).skip(skip).limit(limit),
      OutputFile.countDocuments(filter),
    ]);

    res.json({
      success: true,
      job,
      frames,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.downloadSelectedFrames = async (req, res, next) => {
  try {
    const { fileIds, zipCompressionLevel = 6, archiveName = 'selected_frames.zip' } = req.body;
    if (!Array.isArray(fileIds) || fileIds.length === 0) {
      return next(new AppError('Please select at least one frame to download.', 400, 'NO_FILES_SELECTED'));
    }

    const files = await OutputFile.find({
      _id: { $in: fileIds },
      userId: req.user._id,
    }).select('+filePath');

    if (!files.length) {
      return next(new AppError('No matching frames found.', 404, 'NOT_FOUND'));
    }

    await streamFilesAsZipToResponse(res, files, {
      zipFilename: archiveName.endsWith('.zip') ? archiveName : `${archiveName}.zip`,
      compressionLevel: zipCompressionLevel,
    });
  } catch (err) {
    next(err);
  }
};
