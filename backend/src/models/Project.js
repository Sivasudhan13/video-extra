const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    projectName: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      maxlength: [160, 'Project name cannot exceed 160 characters'],
    },
    originalFileName: {
      type: String,
      required: true,
      trim: true,
    },
    originalFilePath: {
      type: String,
      required: true,
      select: false,
    },
    storageKey: {
      type: String,
      default: null,
      select: false,
    },
    thumbnailPath: {
      type: String,
      default: null,
      select: false,
    },
    thumbnailKey: {
      type: String,
      default: null,
      select: false,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 0,
    },
    duration: {
      type: Number,
      required: true,
      min: 0,
    },
    resolution: {
      width: { type: Number, default: 0 },
      height: { type: Number, default: 0 },
      label: { type: String, default: 'Unknown' },
    },
    frameRate: {
      type: Number,
      default: 0,
    },
    videoCodec: {
      type: String,
      default: 'unknown',
    },
    audioCodec: {
      type: String,
      default: 'none',
    },
    hasAudio: {
      type: Boolean,
      default: false,
    },
    formatName: {
      type: String,
      default: 'unknown',
    },
    status: {
      type: String,
      enum: ['uploaded', 'processing', 'completed', 'failed'],
      default: 'uploaded',
      index: true,
    },
    lastOperation: {
      type: String,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

projectSchema.index({ userId: 1, createdAt: -1 });
projectSchema.index({ userId: 1, projectName: 'text', originalFileName: 'text' });

module.exports = mongoose.model('Project', projectSchema);
