const mongoose = require('mongoose');

const outputFileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProcessingJob',
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    filePath: {
      type: String,
      required: true,
      select: false,
    },
    storageKey: {
      type: String,
      default: null,
      select: false,
    },
    format: {
      type: String,
      required: true,
      lowercase: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 0,
    },
    mimeType: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      enum: [
        'processed_video',
        'processed_audio',
        'original_audio',
        'isolated_vocals',
        'instrumental_track',
        'frame_image',
        'zip_archive',
      ],
      required: true,
      index: true,
    },
    metadata: {
      frameNumber: { type: Number, default: null },
      timestamp: { type: Number, default: null },
      timestampFormatted: { type: String, default: null },
      width: { type: Number, default: null },
      height: { type: Number, default: null },
      compressionPercentage: { type: Number, default: null },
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

outputFileSchema.index({ jobId: 1, category: 1 });

module.exports = mongoose.model('OutputFile', outputFileSchema);
