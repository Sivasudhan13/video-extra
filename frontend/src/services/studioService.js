import api, { API_BASE_URL } from './api';

export const authService = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  getMe: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (payload) => api.patch('/auth/profile', payload).then((r) => r.data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),
};

export const videoService = {
  upload: (file, projectName, { onProgress, signal } = {}) => {
    const formData = new FormData();
    formData.append('video', file);
    if (projectName) formData.append('projectName', projectName);

    return api
      .post('/videos/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal,
        onUploadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      })
      .then((r) => r.data);
  },
  getProject: (id) => api.get(`/videos/${id}`).then((r) => r.data),
  getMetadata: (id) => api.get(`/videos/${id}/metadata`).then((r) => r.data),
  deleteVideo: (id) => api.delete(`/videos/${id}`).then((r) => r.data),
  fetchProtectedBlobUrl: async (path) => {
    const res = await api.get(path, { responseType: 'blob' });
    return URL.createObjectURL(res.data);
  },
  getStreamUrl: (id) => `${API_BASE_URL}/videos/${id}/stream`,
};

export const audioService = {
  getCapabilities: () => api.get('/audio/capabilities').then((r) => r.data),
  process: (payload) => api.post('/audio/process', payload).then((r) => r.data),
  getStatus: (jobId) => api.get(`/audio/${jobId}/status`).then((r) => r.data),
  getResults: (jobId) => api.get(`/audio/${jobId}/results`).then((r) => r.data),
  downloadAdjustedVolume: async (fileId, volume, fallbackName = 'adjusted_audio.mp3') => {
    const res = await api.post(
      '/audio/adjust-volume',
      { fileId, volume },
      { responseType: 'blob' }
    );
    const disposition = res.headers['content-disposition'] || '';
    const match = disposition.match(/filename="([^"]+)"/);
    triggerBlobDownload(res.data, match?.[1] || fallbackName);
  },
};

export const frameService = {
  extract: (payload) => api.post('/frames/extract', payload).then((r) => r.data),
  getStatus: (jobId) => api.get(`/frames/${jobId}/status`).then((r) => r.data),
  getResults: (jobId, page = 1, limit = 36) =>
    api.get(`/frames/${jobId}/results`, { params: { page, limit } }).then((r) => r.data),
  downloadSelectedZip: async (fileIds, zipCompressionLevel = 6, archiveName = 'selected_frames.zip') => {
    const res = await api.post(
      '/frames/download-selected',
      { fileIds, zipCompressionLevel, archiveName },
      { responseType: 'blob' }
    );
    triggerBlobDownload(res.data, archiveName.endsWith('.zip') ? archiveName : `${archiveName}.zip`);
  },
};

export const exportService = {
  getCapabilities: () => api.get('/exports/capabilities').then((r) => r.data),
  create: (payload) => api.post('/exports/create', payload).then((r) => r.data),
  getStatus: (id) => api.get(`/exports/${id}/status`).then((r) => r.data),
  deleteFiles: (fileIds) => api.delete('/exports/files', { data: { fileIds } }).then((r) => r.data),
  downloadFile: async (fileId, fileName) => {
    const res = await api.get(`/exports/${fileId}/download`, { responseType: 'blob' });
    triggerBlobDownload(res.data, fileName || 'download');
  },
  fetchFileBlobUrl: async (fileId) => {
    const res = await api.get(`/exports/${fileId}/download?inline=1`, { responseType: 'blob' });
    return URL.createObjectURL(res.data);
  },
};

export const projectService = {
  list: (params) => api.get('/projects', { params }).then((r) => r.data),
  getById: (id) => api.get(`/projects/${id}`).then((r) => r.data),
  rename: (id, projectName) => api.patch(`/projects/${id}`, { projectName }).then((r) => r.data),
  remove: (id) => api.delete(`/projects/${id}`).then((r) => r.data),
};

export const jobService = {
  list: () => api.get('/jobs').then((r) => r.data),
  getById: (id) => api.get(`/jobs/${id}`).then((r) => r.data),
  cancel: (id) => api.post(`/jobs/${id}/cancel`).then((r) => r.data),
};

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
