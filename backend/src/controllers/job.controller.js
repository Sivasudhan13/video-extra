const ProcessingJob = require('../models/ProcessingJob');
const AppError = require('../utils/AppError');
const { JOB_STATUS } = require('../constants/media');
const jobQueue = require('../services/processing/job-queue.service');

exports.listJobs = async (req, res, next) => {
  try {
    const jobs = await ProcessingJob.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('projectId', 'projectName originalFileName');

    res.json({ success: true, jobs });
  } catch (err) {
    next(err);
  }
};

exports.getJobById = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).populate('outputFiles');

    if (!job) {
      return next(new AppError('Processing job not found.', 404, 'JOB_NOT_FOUND'));
    }

    res.json({ success: true, job });
  } catch (err) {
    next(err);
  }
};

exports.cancelJob = async (req, res, next) => {
  try {
    const job = await ProcessingJob.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!job) {
      return next(new AppError('Processing job not found.', 404, 'JOB_NOT_FOUND'));
    }

    if ([JOB_STATUS.COMPLETED, JOB_STATUS.FAILED, JOB_STATUS.CANCELLED].includes(job.status)) {
      return next(new AppError(`Cannot cancel a job that is already ${job.status}.`, 400, 'INVALID_JOB_STATE'));
    }

    const updated = await jobQueue.cancelJob(job._id);
    res.json({ success: true, job: updated });
  } catch (err) {
    next(err);
  }
};
