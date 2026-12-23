const fs = require('fs');
const path = require('path');
const Project = require('../models/Project');
const ProcessingJob = require('../models/ProcessingJob');
const OutputFile = require('../models/OutputFile');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { AUDIO_OPERATIONS, OPERATION_TYPES, JOB_STATUS } = require('../constants/media');
const { getVocalSeparationStatus } = require('../services/audio/vocal-separation.service');
const { getAvailableCapabilities, runFfmpegCommand } = require('../services/video/ffmpeg.service');
const { buildAudioOutputOptions } = require('../services/audio/audio-conversion.service');
const { ensureDir, safeUnlink, generateSafeFilename } = require('../utils/fileUtils');
const { isS3Enabled, downloadObjectToFile } = require('../services/storage/object-storage.service');
const jobQueue = require('../services/processing/job-queue.service');

exports.getAudioCapabilities = async (req, res, next) => {
  try {
    const [ffmpegCaps, vocalSeparation] = await Promise.all([
      getAvailableCapabilities(),
      Promise.resolve(getVocalSeparationStatus()),
    ]);

    res.json({
      success: true,
      vocalSeparation,
      supportedAudioFormats: ffmpegCaps.audioFormats,
      supportedVideoFormats: ffmpegCaps.videoFormats,
    });
  } catch (err) {
    next(err);
  }
};

exports.processAudio = async (req, res, next) => {
  try {
    const {
      projectId,
      operations,
      noiseIntensity = 'medium',
      outputVideoFormat = 'mp4',
      outputAudioFormat = 'mp3',
      audioBitrate = '192k',
      preserveQuality = true,
      preserveResolution = true,
      recombineVideo = true,
      outputFilename = '',
    } = req.body;

    const project = await Project.findOne({ _id: projectId, userId: req.user._id });
    if (!project) {
      return next(new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND'));
    }

    // Validate mutually exclusive operations
    if (operations.includes(AUDIO_OPERATIONS.REMOVE_ALL_AUDIO) && operations.length > 1) {
      return next(
        new AppError(
          'Remove All Audio cannot be combined with other audio operations.',
          400,
          'MUTUALLY_EXCLUSIVE_OPERATIONS'
        )
      );
    }

    const wantsRemoveVocals = operations.includes(AUDIO_OPERATIONS.REMOVE_VOCALS);
    const wantsKeepVocals =
      operations.includes(AUDIO_OPERATIONS.KEEP_VOCALS_ONLY) ||
      operations.includes(AUDIO_OPERATIONS.REMOVE_BACKGROUND_MUSIC);

    if (wantsRemoveVocals && wantsKeepVocals) {
      return next(
        new AppError(
          'Cannot combine "Remove Vocals" with "Keep Vocals Only" or "Remove Background Music".',
          400,
          'MUTUALLY_EXCLUSIVE_OPERATIONS'
        )
      );
    }

    if (wantsRemoveVocals || wantsKeepVocals) {
      const aiStatus = getVocalSeparationStatus();
      if (!aiStatus.available) {
        return next(new AppError(aiStatus.message, 503, 'VOCAL_SEPARATION_UNAVAILABLE'));
      }
    }

    if (!operations.includes(AUDIO_OPERATIONS.REMOVE_ALL_AUDIO) && !project.hasAudio) {
      return next(
        new AppError(
          'This video has no audio track. You can only use Frame Extractor or Remove All Audio.',
          400,
          'NO_AUDIO_STREAM'
        )
      );
    }

    const job = await ProcessingJob.create({
      userId: req.user._id,
      projectId: project._id,
      operationType: OPERATION_TYPES.AUDIO_PROCESS,
      processingOptions: {
        operations,
        noiseIntensity,
        outputVideoFormat,
        outputAudioFormat,
        audioBitrate,
        preserveQuality,
        preserveResolution,
        recombineVideo,
        outputFilename,
      },
      status: JOB_STATUS.QUEUED,
      progress: 0,
      statusMessage: 'Queued for audio processing',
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

exports.getAudioJobStatus = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.jobId,
      userId: req.user._id,
    });
    if (!job) {
      return next(new AppError('Processing job not found.', 404, 'JOB_NOT_FOUND'));
    }
    res.json({ success: true, job });
  } catch (err) {
    next(err);
  }
};

exports.getAudioJobResults = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.jobId,
      userId: req.user._id,
    });
    if (!job) {
      return next(new AppError('Processing job not found.', 404, 'JOB_NOT_FOUND'));
    }

    const files = await OutputFile.find({
      jobId: job._id,
      userId: req.user._id,
    }).sort({ createdAt: 1 });

    res.json({ success: true, job, files });
  } catch (err) {
    next(err);
  }
};

exports.adjustAudioVolume = async (req, res, next) => {
  const tempFiles = [];
  try {
    const { fileId, volume } = req.body;
    const vol = Math.min(2, Math.max(0, Number(volume)));

    const outputFile = await OutputFile.findOne({
      _id: fileId,
      userId: req.user._id,
    }).select('+filePath +storageKey');

    if (!outputFile) {
      return next(new AppError('Audio file not found or access denied.', 404, 'FILE_NOT_FOUND'));
    }

    await ensureDir(env.tempDir);
    let sourcePath = outputFile.filePath;

    if (!fs.existsSync(sourcePath)) {
      if (isS3Enabled() && outputFile.storageKey) {
        sourcePath = path.join(env.tempDir, generateSafeFilename(`.${outputFile.format}`));
        await downloadObjectToFile(outputFile.storageKey, sourcePath);
        tempFiles.push(sourcePath);
      } else {
        return next(new AppError('Audio file is no longer available.', 404, 'FILE_EXPIRED'));
      }
    }

    const adjustedPath = path.join(env.tempDir, generateSafeFilename(`.${outputFile.format}`));
    tempFiles.push(adjustedPath);

    await runFfmpegCommand((cmd) => {
      cmd
        .input(sourcePath)
        .audioFilters(`volume=${vol.toFixed(2)}`)
        .outputOptions(buildAudioOutputOptions(outputFile.format, '192k'))
        .output(adjustedPath);
    });

    const stat = await fs.promises.stat(adjustedPath);
    const pctLabel = vol === 0 ? 'muted' : `vol_${Math.round(vol * 100)}pct`;
    const ext = path.extname(outputFile.fileName) || `.${outputFile.format}`;
    const base = path.basename(outputFile.fileName, ext);
    const downloadName = `${base}_${pctLabel}${ext}`;

    res.setHeader('Content-Type', outputFile.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('Content-Length', stat.size);

    const stream = fs.createReadStream(adjustedPath);
    const cleanup = async () => {
      for (const f of tempFiles) {
        await safeUnlink(f);
      }
    };
    res.on('finish', cleanup);
    res.on('close', cleanup);
    stream.on('error', async (err) => {
      await cleanup();
      next(err);
    });
    stream.pipe(res);
  } catch (err) {
    for (const f of tempFiles) {
      await safeUnlink(f);
    }
    next(err);
  }
};
