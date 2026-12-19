const Project = require('../models/Project');
const ProcessingJob = require('../models/ProcessingJob');
const OutputFile = require('../models/OutputFile');
const AppError = require('../utils/AppError');
const { deleteProjectMedia } = require('../services/storage/cleanup.service');

exports.listProjects = async (req, res, next) => {
  try {
    const {
      search = '',
      status = '',
      operation = '',
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 12,
    } = req.query;

    const filter = { userId: req.user._id };

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ projectName: regex }, { originalFileName: regex }];
    }
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (operation && operation !== 'all') {
      filter.lastOperation = operation;
    }

    const allowedSort = ['createdAt', 'projectName', 'duration', 'fileSize'];
    const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
    const order = sortOrder === 'asc' ? 1 : -1;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const skip = (pageNum - 1) * limitNum;

    const [projects, total, statsAgg] = await Promise.all([
      Project.find(filter)
        .sort({ [sortField]: order })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Project.countDocuments(filter),
      ProcessingJob.aggregate([
        { $match: { userId: req.user._id } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const projectIds = projects.map((p) => p._id);
    const outputCounts = await OutputFile.aggregate([
      { $match: { projectId: { $in: projectIds }, userId: req.user._id } },
      { $group: { _id: '$projectId', count: { $sum: 1 }, totalSize: { $sum: '$fileSize' } } },
    ]);
    const countMap = new Map(outputCounts.map((c) => [c._id.toString(), c]));

    const enriched = projects.map((p) => {
      const info = countMap.get(p._id.toString());
      return {
        ...p,
        outputCount: info?.count || 0,
        outputTotalSize: info?.totalSize || 0,
      };
    });

    const jobStats = statsAgg.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

    res.json({
      success: true,
      projects: enriched,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
      stats: {
        totalProjects: total,
        completedJobs: jobStats.completed || 0,
        activeJobs: (jobStats.queued || 0) + (jobStats.processing || 0) + (jobStats.analyzing || 0),
        failedJobs: jobStats.failed || 0,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getProjectById = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!project) {
      return next(new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND'));
    }

    const [jobs, outputs] = await Promise.all([
      ProcessingJob.find({ projectId: project._id, userId: req.user._id }).sort({ createdAt: -1 }),
      OutputFile.find({ projectId: project._id, userId: req.user._id }).sort({ createdAt: 1 }),
    ]);

    res.json({
      success: true,
      project,
      jobs,
      outputs,
    });
  } catch (err) {
    next(err);
  }
};

exports.updateProject = async (req, res, next) => {
  try {
    const { projectName } = req.body;
    if (!projectName || !projectName.trim()) {
      return next(new AppError('Project name cannot be empty.', 400, 'VALIDATION_ERROR'));
    }

    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { projectName: projectName.trim() } },
      { new: true }
    );

    if (!project) {
      return next(new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND'));
    }

    res.json({ success: true, project });
  } catch (err) {
    next(err);
  }
};

exports.deleteProject = async (req, res, next) => {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!project) {
      return next(new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND'));
    }

    await deleteProjectMedia(project._id);
    res.json({
      success: true,
      message: 'Project and all associated media files were deleted.',
    });
  } catch (err) {
    next(err);
  }
};
