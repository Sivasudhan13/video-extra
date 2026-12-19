const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const errorHandler = require('./middleware/error.middleware');
const AppError = require('./utils/AppError');

const authRoutes = require('./routes/auth.routes');
const videoRoutes = require('./routes/video.routes');
const audioRoutes = require('./routes/audio.routes');
const framesRoutes = require('./routes/frames.routes');
const exportRoutes = require('./routes/export.routes');
const projectRoutes = require('./routes/project.routes');
const jobRoutes = require('./routes/job.routes');

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/videos', videoRoutes);
app.use('/api/audio', audioRoutes);
app.use('/api/frames', framesRoutes);
app.use('/api/exports', exportRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/jobs', jobRoutes);

app.use((req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
});

app.use(errorHandler);

module.exports = app;
