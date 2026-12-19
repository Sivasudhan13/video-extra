const http = require('http');
const env = require('./config/env');
const connectDB = require('./config/db');
const { seedDefaultUser } = require('./config/seed');
const app = require('./app');
const { ensureDir } = require('./utils/fileUtils');
const { initSocket } = require('./sockets/socket');
const jobQueue = require('./services/processing/job-queue.service');
const { startCleanupScheduler } = require('./services/storage/cleanup.service');

async function startServer() {
  await Promise.all([
    ensureDir(env.uploadDir),
    ensureDir(env.tempDir),
    ensureDir(env.outputDir),
  ]);

  await connectDB();
  await seedDefaultUser();
  await jobQueue.recoverInterruptedJobs();
  startCleanupScheduler();

  const server = http.createServer(app);
  initSocket(server);

  server.listen(env.port, () => {
    console.log(`[Server] Video Processing Studio API listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
