const mongoose = require('mongoose');
const { JOB_STATUS, OPERATION_TYPES } = require('../constants/media');

const processingJobSchema = new mongoose.Schema(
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
    operationType: {
      type: String,
      enum: Object.values(OPERATION_TYPES),
      required: true,
    },
    processingOptions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: Object.values(JOB_STATUS),
      default: JOB_STATUS.QUEUED,
      index: true,
    },
    progress: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    statusMessage: {
      type: String,
      default: 'Queued for processing',
    },
    errorMessage: {
      type: String,
      default: null,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 2,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    outputFiles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'OutputFile',
      },
    ],
  },
  {
    timestamps: true,
  }
);

processingJobSchema.index({ userId: 1, createdAt: -1 });
processingJobSchema.index({ status: 1, createdAt: 1 });

module.exports = mongoose.model('ProcessingJob', processingJobSchema);
