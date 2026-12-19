const env = require('../../config/env');
const ProcessingJob = require('../../models/ProcessingJob');
const Project = require('../../models/Project');
const { JOB_STATUS } = require('../../constants/media');
const { emitJobUpdate } = require('../../sockets/socket');
const { executeProcessingJob } = require('../../workers/processing.worker');

class JobQueueService {
  constructor() {
    this.queue = [];
    this.activeControllers = new Map(); // jobId -> AbortController
    this.runningCount = 0;
  }

  async recoverInterruptedJobs() {
    // Any jobs left mid-flight when server restarted are marked failed for clean error recovery
    await ProcessingJob.updateMany(
      { status: { $in: [JOB_STATUS.ANALYZING, JOB_STATUS.PROCESSING, JOB_STATUS.FINALIZING] } },
      {
        $set: {
          status: JOB_STATUS.FAILED,
          errorMessage: 'Processing was interrupted by a server restart. Please retry.',
          completedAt: new Date(),
        },
      }
    );

    const queuedJobs = await ProcessingJob.find({ status: JOB_STATUS.QUEUED }).sort({ createdAt: 1 });
    for (const job of queuedJobs) {
      this.enqueue(job._id.toString());
    }
  }

  enqueue(jobId) {
    const id = jobId.toString();
    if (!this.queue.includes(id) && !this.activeControllers.has(id)) {
      this.queue.push(id);
      this.drain();
    }
  }

  async cancelJob(jobId) {
    const id = jobId.toString();
    const qIdx = this.queue.indexOf(id);
    if (qIdx !== -1) {
      this.queue.splice(qIdx, 1);
    }

    const controller = this.activeControllers.get(id);
    if (controller) {
      controller.abort();
    }

    const job = await ProcessingJob.findByIdAndUpdate(
      id,
      {
        $set: {
          status: JOB_STATUS.CANCELLED,
          statusMessage: 'Cancelled by user',
          completedAt: new Date(),
        },
      },
      { new: true }
    );

    if (job) {
      emitJobUpdate(job.userId, job);
    }
    return job;
  }

  drain() {
    while (this.runningCount < env.maxConcurrentJobs && this.queue.length > 0) {
      const nextJobId = this.queue.shift();
      this.runJob(nextJobId);
    }
  }

  async runJob(jobId) {
    this.runningCount += 1;
    const controller = new AbortController();
    this.activeControllers.set(jobId, controller);

    try {
      const job = await ProcessingJob.findById(jobId);
      if (!job || job.status === JOB_STATUS.CANCELLED) {
        return;
      }

      job.attempts += 1;
      job.startedAt = job.startedAt || new Date();
      job.status = JOB_STATUS.ANALYZING;
      job.errorMessage = null;
      await job.save();
      emitJobUpdate(job.userId, job);

      let lastEmittedProgress = -1;
      const updateStatus = async (status, progress, statusMessage) => {
        if (controller.signal.aborted) return;
        const shouldPersist =
          status !== job.status ||
          progress === null ||
          Math.abs((progress ?? 0) - lastEmittedProgress) >= 2;

        job.status = status;
        job.progress = progress;
        job.statusMessage = statusMessage;

        if (shouldPersist) {
          lastEmittedProgress = progress ?? -1;
          await ProcessingJob.updateOne(
            { _id: job._id },
            { $set: { status, progress, statusMessage } }
          );
          emitJobUpdate(job.userId, job);
        }
      };

      const outputs = await executeProcessingJob(job, updateStatus, controller.signal);

      if (controller.signal.aborted) {
        return;
      }

      const outputIds = outputs.map((o) => o._id);
      job.status = JOB_STATUS.COMPLETED;
      job.progress = 100;
      job.statusMessage = 'Processing completed';
      job.outputFiles = outputIds;
      job.completedAt = new Date();
      await job.save();

      await Project.updateOne({ _id: job.projectId }, { $set: { status: 'completed' } });
      emitJobUpdate(job.userId, job);
    } catch (err) {
      if (err.message === 'JOB_CANCELLED' || controller.signal.aborted) {
        return;
      }

      const job = await ProcessingJob.findById(jobId);
      if (!job) return;

      if (!err.nonRetryable && job.attempts < job.maxAttempts) {
        job.status = JOB_STATUS.QUEUED;
        job.statusMessage = `Retrying (attempt ${job.attempts + 1}/${job.maxAttempts})...`;
        job.errorMessage = err.message;
        await job.save();
        emitJobUpdate(job.userId, job);
        this.queue.push(jobId);
      } else {
        job.status = JOB_STATUS.FAILED;
        job.statusMessage = 'Processing failed';
        job.errorMessage = err.message || 'Processing failed unexpectedly.';
        job.completedAt = new Date();
        await job.save();

        await Project.updateOne({ _id: job.projectId }, { $set: { status: 'failed' } });
        emitJobUpdate(job.userId, job);
      }
    } finally {
      this.activeControllers.delete(jobId);
      this.runningCount = Math.max(0, this.runningCount - 1);
      this.drain();
    }
  }
}

module.exports = new JobQueueService();
