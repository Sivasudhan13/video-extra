const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const Project = require('../models/Project');
const OutputFile = require('../models/OutputFile');
const {
  JOB_STATUS,
  OPERATION_TYPES,
  AUDIO_OPERATIONS,
} = require('../constants/media');
const {
  ensureDir,
  safeRemoveDir,
  generateSafeFilename,
  sanitizeDownloadName,
} = require('../utils/fileUtils');
const { runFfmpegCommand } = require('../services/video/ffmpeg.service');
const {
  extractOriginalAudio,
  muteVideo,
  recombineVideoAudio,
} = require('../services/audio/audio-extraction.service');
const { reduceBackgroundNoise } = require('../services/audio/noise-reduction.service');
const {
  getVocalSeparationStatus,
  separateVocals,
} = require('../services/audio/vocal-separation.service');
const {
  getAudioFormatConfig,
  getVideoFormatConfig,
  buildAudioOutputOptions,
} = require('../services/audio/audio-conversion.service');
const { extractRawFrames } = require('../services/frames/frame-extraction.service');
const { exportExtractedFrames } = require('../services/frames/frame-export.service');
const { createZipArchiveFile } = require('../services/archive/zip.service');
const {
  isS3Enabled,
  uploadLocalFileToObjectStorage,
  downloadObjectToFile,
} = require('../services/storage/object-storage.service');

function buildExpirationDate() {
  return new Date(Date.now() + env.fileRetentionHours * 3600 * 1000);
}

async function createOutputRecord({
  userId,
  projectId,
  jobId,
  fileName,
  filePath,
  format,
  mimeType,
  category,
  metadata = {},
}) {
  const stat = await fs.promises.stat(filePath);
  let storageKey = null;
  if (isS3Enabled()) {
    const key = `outputs/${userId}/${jobId}/${path.basename(filePath)}`;
    storageKey = await uploadLocalFileToObjectStorage(filePath, key, mimeType);
  }
  return OutputFile.create({
    userId,
    projectId,
    jobId,
    fileName,
    filePath,
    storageKey,
    format,
    fileSize: stat.size,
    mimeType,
    category,
    metadata,
    expiresAt: buildExpirationDate(),
  });
}

async function processAudioJob(job, project, updateStatus, signal) {
  const opts = job.processingOptions || {};
  const operations = Array.isArray(opts.operations) ? opts.operations : [];
  const baseName = sanitizeDownloadName(
    opts.outputFilename || path.parse(project.originalFileName).name || 'output'
  );
  const outputVideoFormat = opts.outputVideoFormat || 'mp4';
  const outputAudioFormat = opts.outputAudioFormat || 'mp3';
  const audioBitrate = opts.audioBitrate || '192k';
  const noiseIntensity = opts.noiseIntensity || 'medium';
  const preserveQuality = opts.preserveQuality !== false;
  const recombineVideo = opts.recombineVideo !== false;

  const jobTempDir = path.join(env.tempDir, `job_${job._id}`);
  const jobOutDir = path.join(env.outputDir, `job_${job._id}`);
  await ensureDir(jobTempDir);
  await ensureDir(jobOutDir);

  const createdOutputs = [];

  try {
    await updateStatus(JOB_STATUS.ANALYZING, 5, 'Validating audio stream and options...');

    if (operations.includes(AUDIO_OPERATIONS.REMOVE_ALL_AUDIO)) {
      if (operations.length > 1) {
        const err = new Error('Remove All Audio cannot be combined with other audio operations.');
        err.nonRetryable = true;
        throw err;
      }

      await updateStatus(JOB_STATUS.PROCESSING, 15, 'Muting video audio track...');
      const videoCfg = getVideoFormatConfig(outputVideoFormat);
      const outPath = path.join(jobOutDir, generateSafeFilename(videoCfg.ext));

      await muteVideo(project.originalFilePath, outPath, {
        outputVideoFormat,
        preserveQuality,
        duration: project.duration,
        signal,
        onProgress: (pct) => {
          updateStatus(JOB_STATUS.PROCESSING, Math.min(95, 15 + Math.round(pct * 0.8)), 'Creating muted video...');
        },
      });

      const outDoc = await createOutputRecord({
        userId: job.userId,
        projectId: project._id,
        jobId: job._id,
        fileName: `${baseName}_muted${videoCfg.ext}`,
        filePath: outPath,
        format: outputVideoFormat,
        mimeType: videoCfg.mimeType,
        category: 'processed_video',
      });
      createdOutputs.push(outDoc);
      return createdOutputs;
    }

    if (!project.hasAudio) {
      const err = new Error('This video does not contain an audio track to process.');
      err.nonRetryable = true;
      throw err;
    }

    const wantsRemoveVocals = operations.includes(AUDIO_OPERATIONS.REMOVE_VOCALS);
    const wantsKeepVocals =
      operations.includes(AUDIO_OPERATIONS.KEEP_VOCALS_ONLY) ||
      operations.includes(AUDIO_OPERATIONS.REMOVE_BACKGROUND_MUSIC);

    if (wantsRemoveVocals && wantsKeepVocals) {
      const err = new Error('Cannot simultaneously remove vocals and keep vocals only.');
      err.nonRetryable = true;
      throw err;
    }

    if (wantsRemoveVocals || wantsKeepVocals) {
      const aiStatus = getVocalSeparationStatus();
      if (!aiStatus.available) {
        const err = new Error(aiStatus.message);
        err.nonRetryable = true;
        throw err;
      }
    }

    // Step 1: Extract original audio as lossless WAV for processing
    await updateStatus(JOB_STATUS.PROCESSING, 15, 'Extracting source audio...');
    const rawWavPath = path.join(jobTempDir, 'source_audio.wav');
    await extractOriginalAudio(project.originalFilePath, rawWavPath, {
      format: 'wav',
      duration: project.duration,
      signal,
      onProgress: (pct) => {
        updateStatus(JOB_STATUS.PROCESSING, 15 + Math.round(pct * 0.15), 'Extracting source audio...');
      },
    });

    const audioCfg = getAudioFormatConfig(outputAudioFormat);

    // Save original extracted audio if requested (or always as reference when extracting)
    if (operations.includes(AUDIO_OPERATIONS.EXTRACT_ORIGINAL_AUDIO)) {
      const origOutPath = path.join(jobOutDir, generateSafeFilename(audioCfg.ext));
      await extractOriginalAudio(project.originalFilePath, origOutPath, {
        format: outputAudioFormat,
        bitrate: audioBitrate,
        duration: project.duration,
        signal,
      });
      createdOutputs.push(
        await createOutputRecord({
          userId: job.userId,
          projectId: project._id,
          jobId: job._id,
          fileName: `${baseName}_original_audio${audioCfg.ext}`,
          filePath: origOutPath,
          format: outputAudioFormat,
          mimeType: audioCfg.mimeType,
          category: 'original_audio',
        })
      );
    }

    let workingAudioPath = rawWavPath;

    // Step 2: Noise Reduction (FFmpeg afftdn + frequency filtering)
    if (operations.includes(AUDIO_OPERATIONS.REMOVE_NOISE)) {
      await updateStatus(JOB_STATUS.PROCESSING, 35, `Applying ${noiseIntensity} noise reduction...`);
      const denoisedWavPath = path.join(jobTempDir, 'denoised.wav');
      await reduceBackgroundNoise(workingAudioPath, denoisedWavPath, {
        intensity: noiseIntensity,
        format: 'wav',
        duration: project.duration,
        signal,
        onProgress: (pct) => {
          updateStatus(JOB_STATUS.PROCESSING, 35 + Math.round(pct * 0.2), 'Reducing background noise...');
        },
      });
      workingAudioPath = denoisedWavPath;
    }

    // Step 3: AI Vocal Separation (only when configured)
    if (wantsRemoveVocals || wantsKeepVocals) {
      await updateStatus(JOB_STATUS.PROCESSING, null, 'Running AI vocal separation...');
      const stemsDir = path.join(jobTempDir, 'stems');
      await ensureDir(stemsDir);
      const { vocalsPath, instrumentalPath } = await separateVocals(workingAudioPath, stemsDir, {
        signal,
      });

      // Save both stems in requested audio format
      const vocalsOutPath = path.join(jobOutDir, generateSafeFilename(audioCfg.ext));
      await runFfmpegCommand(
        (cmd) => {
          cmd.input(vocalsPath).outputOptions(buildAudioOutputOptions(outputAudioFormat, audioBitrate)).output(vocalsOutPath);
        },
        { signal }
      );
      createdOutputs.push(
        await createOutputRecord({
          userId: job.userId,
          projectId: project._id,
          jobId: job._id,
          fileName: `${baseName}_vocals${audioCfg.ext}`,
          filePath: vocalsOutPath,
          format: outputAudioFormat,
          mimeType: audioCfg.mimeType,
          category: 'isolated_vocals',
        })
      );

      const instOutPath = path.join(jobOutDir, generateSafeFilename(audioCfg.ext));
      await runFfmpegCommand(
        (cmd) => {
          cmd.input(instrumentalPath).outputOptions(buildAudioOutputOptions(outputAudioFormat, audioBitrate)).output(instOutPath);
        },
        { signal }
      );
      createdOutputs.push(
        await createOutputRecord({
          userId: job.userId,
          projectId: project._id,
          jobId: job._id,
          fileName: `${baseName}_instrumental${audioCfg.ext}`,
          filePath: instOutPath,
          format: outputAudioFormat,
          mimeType: audioCfg.mimeType,
          category: 'instrumental_track',
        })
      );

      workingAudioPath = wantsRemoveVocals ? instrumentalPath : vocalsPath;
    }

    // Step 4: Export final processed audio (unless only extract_original_audio was selected)
    const onlyOriginalExtract =
      operations.length === 1 && operations[0] === AUDIO_OPERATIONS.EXTRACT_ORIGINAL_AUDIO;

    if (!onlyOriginalExtract) {
      await updateStatus(JOB_STATUS.PROCESSING, 65, 'Encoding processed audio...');
      const processedAudioPath = path.join(jobOutDir, generateSafeFilename(audioCfg.ext));
      await runFfmpegCommand(
        (cmd) => {
          cmd
            .input(workingAudioPath)
            .outputOptions(buildAudioOutputOptions(outputAudioFormat, audioBitrate))
            .output(processedAudioPath);
        },
        { totalDuration: project.duration, signal }
      );

      createdOutputs.push(
        await createOutputRecord({
          userId: job.userId,
          projectId: project._id,
          jobId: job._id,
          fileName: `${baseName}_processed_audio${audioCfg.ext}`,
          filePath: processedAudioPath,
          format: outputAudioFormat,
          mimeType: audioCfg.mimeType,
          category: 'processed_audio',
        })
      );

      // Step 5: Recombine processed audio with video if requested
      if (recombineVideo) {
        await updateStatus(JOB_STATUS.PROCESSING, 75, 'Recombining processed audio with video...');
        const videoCfg = getVideoFormatConfig(outputVideoFormat);
        const outVideoPath = path.join(jobOutDir, generateSafeFilename(videoCfg.ext));

        await recombineVideoAudio(project.originalFilePath, workingAudioPath, outVideoPath, {
          outputVideoFormat,
          preserveQuality,
          audioBitrate,
          duration: project.duration,
          signal,
          onProgress: (pct) => {
            updateStatus(
              JOB_STATUS.PROCESSING,
              Math.min(95, 75 + Math.round(pct * 0.2)),
              'Recombining video and audio...'
            );
          },
        });

        createdOutputs.push(
          await createOutputRecord({
            userId: job.userId,
            projectId: project._id,
            jobId: job._id,
            fileName: `${baseName}_processed${videoCfg.ext}`,
            filePath: outVideoPath,
            format: outputVideoFormat,
            mimeType: videoCfg.mimeType,
            category: 'processed_video',
          })
        );
      }
    }

    return createdOutputs;
  } finally {
    await safeRemoveDir(jobTempDir);
  }
}

async function processFrameJob(job, project, updateStatus, signal) {
  const opts = job.processingOptions || {};
  const jobTempDir = path.join(env.tempDir, `job_${job._id}`);
  const jobOutDir = path.join(env.outputDir, `job_${job._id}`);
  await ensureDir(jobTempDir);
  await ensureDir(jobOutDir);

  try {
    await updateStatus(JOB_STATUS.ANALYZING, 5, 'Analyzing video timeline...');

    const rawFrames = await extractRawFrames(project.originalFilePath, jobTempDir, {
      mode: opts.mode || 'interval',
      intervalSeconds: opts.intervalSeconds || 1,
      specificTimestamp: opts.specificTimestamp || 0,
      startTime: opts.startTime || 0,
      endTime: opts.endTime ?? null,
      videoDuration: project.duration,
      signal,
      onProgress: (pct) => {
        updateStatus(
          JOB_STATUS.PROCESSING,
          Math.min(60, 10 + Math.round(pct * 0.5)),
          'Extracting frames from video...'
        );
      },
    });

    if (!rawFrames.length) {
      const err = new Error('No frames could be extracted for the selected range or timestamp.');
      err.nonRetryable = true;
      throw err;
    }

    await updateStatus(JOB_STATUS.PROCESSING, 62, `Optimizing ${rawFrames.length} extracted frames...`);

    const exported = await exportExtractedFrames(rawFrames, jobOutDir, {
      imageFormat: opts.imageFormat || 'jpg',
      quality: opts.quality || 85,
      resolutionPreset: opts.resolutionPreset || 'original',
      maxWidth: opts.maxWidth || null,
      maxHeight: opts.maxHeight || null,
      compress: opts.compress !== false,
      filenamePrefix: opts.filenamePrefix || 'frame',
      startNumber: opts.startNumber || 1,
      signal,
      onProgress: (pct) => {
        updateStatus(
          JOB_STATUS.PROCESSING,
          Math.min(95, 62 + Math.round(pct * 0.33)),
          `Compressing frames (${pct}%)...`
        );
      },
    });

    await updateStatus(JOB_STATUS.FINALIZING, 96, 'Saving frame records...');

    const expiresAt = buildExpirationDate();
    const recordsToInsert = [];
    for (const item of exported) {
      let storageKey = null;
      if (isS3Enabled()) {
        const key = `outputs/${job.userId}/${job._id}/${path.basename(item.filePath)}`;
        storageKey = await uploadLocalFileToObjectStorage(item.filePath, key, item.mimeType);
      }
      recordsToInsert.push({
        userId: job.userId,
        projectId: project._id,
        jobId: job._id,
        fileName: item.fileName,
        filePath: item.filePath,
        storageKey,
        format: item.format,
        fileSize: item.fileSize,
        mimeType: item.mimeType,
        category: 'frame_image',
        metadata: item.metadata,
        expiresAt,
      });
    }
    const docs = await OutputFile.insertMany(recordsToInsert);

    return docs;
  } finally {
    await safeRemoveDir(jobTempDir);
  }
}

async function processExportBundleJob(job, project, updateStatus) {
  const opts = job.processingOptions || {};
  const fileIds = Array.isArray(opts.fileIds) ? opts.fileIds : [];
  const compressionLevel = opts.zipCompressionLevel ?? 6;
  const archiveName = sanitizeDownloadName(opts.archiveName || `${project.projectName}_export`) + '.zip';

  const jobOutDir = path.join(env.outputDir, `job_${job._id}`);
  await ensureDir(jobOutDir);

  await updateStatus(JOB_STATUS.ANALYZING, 10, 'Gathering selected files...');
  const files = await OutputFile.find({
    _id: { $in: fileIds },
    userId: job.userId,
    projectId: project._id,
  }).select('+filePath');

  if (!files.length) {
    const err = new Error('No valid output files found for export.');
    err.nonRetryable = true;
    throw err;
  }

  const zipPath = path.join(jobOutDir, generateSafeFilename('.zip'));
  await updateStatus(JOB_STATUS.PROCESSING, 25, 'Streaming files into ZIP archive...');

  await createZipArchiveFile(files, zipPath, {
    compressionLevel,
    onProgress: (pct) => {
      updateStatus(JOB_STATUS.PROCESSING, 25 + Math.round(pct * 0.7), 'Compressing ZIP archive...');
    },
  });

  const zipDoc = await createOutputRecord({
    userId: job.userId,
    projectId: project._id,
    jobId: job._id,
    fileName: archiveName,
    filePath: zipPath,
    format: 'zip',
    mimeType: 'application/zip',
    category: 'zip_archive',
  });

  return [zipDoc];
}

async function executeProcessingJob(job, updateStatus, signal) {
  const project = await Project.findById(job.projectId).select('+originalFilePath +storageKey');
  if (!project) {
    const err = new Error('Associated project no longer exists.');
    err.nonRetryable = true;
    throw err;
  }

  if (!fs.existsSync(project.originalFilePath)) {
    if (isS3Enabled() && project.storageKey) {
      await ensureDir(path.dirname(project.originalFilePath));
      await downloadObjectToFile(project.storageKey, project.originalFilePath);
    } else {
      const err = new Error('Original video file is missing from storage.');
      err.nonRetryable = true;
      throw err;
    }
  }

  project.status = 'processing';
  project.lastOperation = job.operationType;
  await project.save();

  if (job.operationType === OPERATION_TYPES.AUDIO_PROCESS) {
    return processAudioJob(job, project, updateStatus, signal);
  }
  if (job.operationType === OPERATION_TYPES.FRAME_EXTRACT) {
    return processFrameJob(job, project, updateStatus, signal);
  }
  if (job.operationType === OPERATION_TYPES.EXPORT_BUNDLE) {
    return processExportBundleJob(job, project, updateStatus);
  }

  const err = new Error(`Unsupported operation type: ${job.operationType}`);
  err.nonRetryable = true;
  throw err;
}

module.exports = {
  executeProcessingJob,
};
