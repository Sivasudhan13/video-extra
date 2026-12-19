const fs = require('fs');
const path = require('path');
const Project = require('../models/Project');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { safeUnlink } = require('../utils/fileUtils');
const {
  validateVideoFile,
  generateVideoThumbnail,
} = require('../services/video/video-validation.service');
const { deleteProjectMedia } = require('../services/storage/cleanup.service');
const {
  isS3Enabled,
  uploadLocalFileToObjectStorage,
  getObjectReadStream,
} = require('../services/storage/object-storage.service');

exports.uploadVideo = async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('No video file uploaded.', 400, 'NO_FILE'));
  }

  const uploadedPath = req.file.path;

  try {
    const metadata = await validateVideoFile(uploadedPath, req.file.size);
    const thumbnailPath = await generateVideoThumbnail(uploadedPath, metadata.duration).catch(() => null);

    const customName = (req.body.projectName || '').trim();
    const defaultName = path.parse(req.file.originalname || 'Untitled Video').name;

    let storageKey = null;
    let thumbnailKey = null;
    if (isS3Enabled()) {
      const videoKey = `uploads/${req.user._id}/${path.basename(uploadedPath)}`;
      storageKey = await uploadLocalFileToObjectStorage(
        uploadedPath,
        videoKey,
        req.file.mimetype || 'video/mp4'
      );
      if (thumbnailPath) {
        const thumbKey = `thumbnails/${req.user._id}/${path.basename(thumbnailPath)}`;
        thumbnailKey = await uploadLocalFileToObjectStorage(thumbnailPath, thumbKey, 'image/jpeg');
      }
    }

    const project = await Project.create({
      userId: req.user._id,
      projectName: customName || defaultName,
      originalFileName: req.file.originalname,
      originalFilePath: uploadedPath,
      storageKey,
      thumbnailPath,
      thumbnailKey,
      fileSize: req.file.size,
      duration: metadata.duration,
      resolution: metadata.resolution,
      frameRate: metadata.frameRate,
      videoCodec: metadata.videoCodec,
      audioCodec: metadata.audioCodec,
      hasAudio: metadata.hasAudio,
      formatName: metadata.formatName,
      status: 'uploaded',
      expiresAt: new Date(Date.now() + env.fileRetentionHours * 3600 * 1000),
    });

    const safeProject = await Project.findById(project._id);
    res.status(201).json({
      success: true,
      project: safeProject,
      metadata,
    });
  } catch (err) {
    await safeUnlink(uploadedPath);
    next(err);
  }
};

exports.getVideoProject = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!project) {
      return next(new AppError('Video project not found.', 404, 'NOT_FOUND'));
    }
    res.json({ success: true, project });
  } catch (err) {
    next(err);
  }
};

exports.getVideoMetadata = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!project) {
      return next(new AppError('Video project not found.', 404, 'NOT_FOUND'));
    }

    res.json({
      success: true,
      metadata: {
        fileName: project.originalFileName,
        fileSize: project.fileSize,
        duration: project.duration,
        resolution: project.resolution,
        frameRate: project.frameRate,
        videoCodec: project.videoCodec,
        audioCodec: project.audioCodec,
        hasAudio: project.hasAudio,
        formatName: project.formatName,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.streamVideo = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).select('+originalFilePath +storageKey');

    if (!project) {
      return next(new AppError('Video file not found.', 404, 'NOT_FOUND'));
    }

    const ext = path.extname(project.originalFileName).toLowerCase();
    const mimeMap = {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo',
      '.m4v': 'video/mp4',
    };
    const contentType = mimeMap[ext] || 'video/mp4';

    if (!fs.existsSync(project.originalFilePath)) {
      if (isS3Enabled() && project.storageKey) {
        const range = req.headers.range || null;
        const s3Obj = await getObjectReadStream(project.storageKey, range);
        if (range && s3Obj.contentRange) {
          res.writeHead(206, {
            'Content-Range': s3Obj.contentRange,
            'Accept-Ranges': 'bytes',
            'Content-Length': s3Obj.contentLength,
            'Content-Type': contentType,
          });
        } else {
          res.writeHead(200, {
            'Content-Length': s3Obj.contentLength || project.fileSize,
            'Content-Type': contentType,
          });
        }
        return s3Obj.stream.pipe(res);
      }
      return next(new AppError('Video file not found.', 404, 'NOT_FOUND'));
    }

    const stat = await fs.promises.stat(project.originalFilePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(project.originalFilePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(project.originalFilePath).pipe(res);
    }
  } catch (err) {
    next(err);
  }
};

exports.getVideoThumbnail = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).select('+thumbnailPath +thumbnailKey');

    if (!project) {
      return next(new AppError('Thumbnail not available.', 404, 'NOT_FOUND'));
    }

    if (project.thumbnailPath && fs.existsSync(project.thumbnailPath)) {
      res.setHeader('Content-Type', 'image/jpeg');
      return fs.createReadStream(project.thumbnailPath).pipe(res);
    }

    if (isS3Enabled() && project.thumbnailKey) {
      const s3Obj = await getObjectReadStream(project.thumbnailKey);
      res.setHeader('Content-Type', 'image/jpeg');
      return s3Obj.stream.pipe(res);
    }

    return next(new AppError('Thumbnail not available.', 404, 'NOT_FOUND'));
  } catch (err) {
    next(err);
  }
};

exports.deleteVideo = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!project) {
      return next(new AppError('Video project not found.', 404, 'NOT_FOUND'));
    }

    await deleteProjectMedia(project._id);
    res.json({ success: true, message: 'Video project and associated files deleted.' });
  } catch (err) {
    next(err);
  }
};
