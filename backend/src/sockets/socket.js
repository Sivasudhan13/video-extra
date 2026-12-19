const { Server } = require('socket.io');
const env = require('../config/env');
const { verifyAccessToken } = require('../utils/jwt');

let ioInstance = null;

function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.clientUrl,
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace('Bearer ', '').trim();

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyAccessToken(token);
      socket.userId = decoded.sub;
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const room = `user:${socket.userId}`;
    socket.join(room);

    socket.on('disconnect', () => {
      socket.leave(room);
    });
  });

  return ioInstance;
}

function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
}

function emitJobUpdate(userId, job) {
  emitToUser(userId, 'job:update', {
    jobId: job._id.toString(),
    projectId: job.projectId.toString(),
    operationType: job.operationType,
    status: job.status,
    progress: job.progress,
    statusMessage: job.statusMessage,
    errorMessage: job.errorMessage,
    outputFiles: job.outputFiles || [],
    completedAt: job.completedAt,
  });
}

module.exports = {
  initSocket,
  emitToUser,
  emitJobUpdate,
};
