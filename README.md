# Lumina Studio — Professional Video Processing Studio (MERN)

A production-ready MERN Stack Video Processing Web Application featuring FFprobe media validation, FFmpeg audio processing & noise reduction, an AI vocal separation provider adapter, high-precision frame extraction with Sharp image compression, streaming ZIP exports, JWT authentication with refresh tokens, and real-time Socket.IO job progress updates.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router DOM, Axios, Lucide React, Framer Motion, React Dropzone, Socket.IO Client, HTML5 Video & Web Audio API
- **Backend:** Node.js, Express.js, MongoDB + Mongoose, JWT + bcryptjs, Multer, `fluent-ffmpeg` (`ffmpeg-static` / `ffprobe-static` fallback), Sharp, Archiver (streaming ZIP), Socket.IO, Helmet, CORS, Rate Limiting

---

## Project Structure

```text
├── backend/
│   ├── src/
│   │   ├── config/          # Environment & MongoDB connection
│   │   ├── constants/       # Supported formats, job states, operation enums
│   │   ├── controllers/     # Auth, Video, Audio, Frames, Export, Project, Job
│   │   ├── middleware/      # JWT auth, Multer upload, validation, error handler
│   │   ├── models/          # User, Project, ProcessingJob, OutputFile
│   │   ├── routes/          # REST API route definitions
│   │   ├── services/        # video/, audio/, frames/, archive/, storage/, processing/
│   │   ├── sockets/         # Socket.IO server with JWT handshake
│   │   ├── utils/           # AppError, fileUtils (path traversal guard), JWT helpers
│   │   ├── validators/      # express-validator schemas
│   │   ├── workers/         # Background FFmpeg/Sharp job execution
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── uploads/
│   ├── temp/
│   ├── outputs/
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/      # common/, layout/, upload/, video/, audio/, export/
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext, SocketContext
│   │   ├── pages/           # Login, Dashboard, VocalRemover, FrameExtractor, ProjectHistory, Settings, NotFound
│   │   ├── routes/
│   │   ├── services/        # Axios client + refresh interceptor & studio API services
│   │   ├── styles/
│   │   └── utils/
│   └── .env.example
├── package.json
└── README.md
```

---

## Installation & Setup

### 1. Prerequisites
- **Node.js** v18+ (tested on v22.17.0)
- **MongoDB** (Local MongoDB Community Server or MongoDB Atlas)
- **FFmpeg & FFprobe**:
  - The backend automatically uses `ffmpeg-static` and `ffprobe-static` installed via npm.
  - For production Linux/Windows servers, you may also install system FFmpeg (`winget install Gyan.FFmpeg` on Windows, `apt install ffmpeg` on Ubuntu/Debian, `brew install ffmpeg` on macOS) and optionally set `FFMPEG_PATH` / `FFPROBE_PATH` in `backend/.env`.

### 2. Install Dependencies
```bash
npm run install:all
```
Or independently:
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Environment Configuration
Copy the example environment files and configure your secrets:

**Backend (`backend/.env`):**
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/video_processing_studio
JWT_SECRET=your_super_secret_jwt_key_at_least_32_characters
JWT_REFRESH_SECRET=your_super_secret_refresh_key_at_least_32_characters
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
UPLOAD_DIR=./uploads
TEMP_DIR=./temp
OUTPUT_DIR=./outputs
MAX_FILE_SIZE=524288000
MAX_VIDEO_DURATION=3600
FFMPEG_PATH=
FFPROBE_PATH=
VOCAL_SEPARATION_PROVIDER=none
VOCAL_SEPARATION_API_KEY=
VOCAL_SEPARATION_API_URL=
MAX_CONCURRENT_JOBS=2
FILE_RETENTION_HOURS=24
```

**Frontend (`frontend/.env`):**
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

### 4. AI Vocal Separation Configuration (Optional)
True vocal separation requires an AI source-separation provider (Demucs/Spleeter). Ordinary FFmpeg filters are used only for noise reduction (`afftdn` + frequency filtering).
- To enable AI vocal separation, set `VOCAL_SEPARATION_PROVIDER=replicate` (or `custom_http`) and `VOCAL_SEPARATION_API_KEY=<your-key>` in `backend/.env`.
- When set to `none` or unconfigured, AI vocal separation options are clearly disabled in the UI and rejected cleanly by the API.

---

## Running the Application

### Development
Start the backend (with nodemon):
```bash
npm run dev:backend
```
Start the frontend (Vite dev server):
```bash
npm run dev:frontend
```
Open `http://localhost:5173` in your browser.

---

## Testing

Run the backend media-processing integration test suite (tests FFprobe validation, thumbnail generation, audio extraction, noise reduction, mute/recombine, AI adapter guard, Sharp frame compression, and streaming ZIP):
```bash
cd backend
npm test
```

Build the frontend production bundle:
```bash
cd frontend
npm run build
```

---

## Production Deployment

1. Set `NODE_ENV=production` and strong random `JWT_SECRET` / `JWT_REFRESH_SECRET` values in `backend/.env`.
2. Point `MONGODB_URI` to your MongoDB Atlas cluster or secured MongoDB instance.
3. Set `CLIENT_URL` to your production frontend origin (e.g., `https://studio.yourdomain.com`).
4. Build the frontend (`cd frontend && npm run build`) and serve `frontend/dist/` behind Nginx, Caddy, or a static CDN, proxying `/api` and `/socket.io` to the Node.js backend (`npm run start:backend`).
5. Ensure persistent disk storage (or mounted volume) for `uploads/` and `outputs/` with `FILE_RETENTION_HOURS` configured for automatic cleanup.
