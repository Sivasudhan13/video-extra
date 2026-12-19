import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Trash2,
  AudioWaveform,
  Images,
  Download,
  FolderOpen,
  Edit3,
  Check,
  X,
} from 'lucide-react';
import { projectService, exportService } from '../services/studioService';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import LoadingSkeleton from '../components/common/LoadingSkeleton';
import ExportModal from '../components/export/ExportModal';
import { formatBytes, formatDuration, formatDate } from '../utils/formatters';

export default function ProjectHistory() {
  const navigate = useNavigate();
  const toast = useToast();
  const { refreshUser } = useAuth();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [exportTarget, setExportTarget] = useState(null);
  const [exportFiles, setExportFiles] = useState([]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const data = await projectService.list({
        search,
        status: statusFilter,
        sortBy,
        sortOrder,
        limit: 24,
      });
      setProjects(data.projects || []);
    } catch (_) {
      toast.error('Failed to load project history.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    const timer = setTimeout(loadProjects, 200);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  const handleRename = async (id) => {
    if (!editingName.trim()) return;
    try {
      const res = await projectService.rename(id, editingName.trim());
      setProjects((prev) => prev.map((p) => (p._id === id ? { ...p, projectName: res.project.projectName } : p)));
      setEditingId(null);
      toast.success('Project renamed.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not rename project.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await projectService.remove(deleteTarget._id);
      setProjects((prev) => prev.filter((p) => p._id !== deleteTarget._id));
      toast.success('Project and associated media deleted.');
      setDeleteTarget(null);
      refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const openOutputsModal = async (proj) => {
    try {
      const data = await projectService.getById(proj._id);
      if (!data.outputs?.length) {
        toast.info('No output files generated for this project yet.');
        return;
      }
      setExportFiles(data.outputs);
      setExportTarget(proj);
    } catch (_) {
      toast.error('Failed to load project outputs.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#19171D] dark:text-white">My Projects</h1>
          <p className="mt-1 text-sm text-[#55515E] dark:text-gray-400">
            Manage uploaded videos, continue processing, and download outputs.
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#55515E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project or filename..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="uploaded">Uploaded</option>
          <option value="processing">Processing</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
        </select>

        <select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [f, o] = e.target.value.split(':');
            setSortBy(f);
            setSortOrder(o);
          }}
          className="px-3.5 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
        >
          <option value="createdAt:desc">Newest First</option>
          <option value="createdAt:asc">Oldest First</option>
          <option value="projectName:asc">Name (A-Z)</option>
          <option value="duration:desc">Longest Duration</option>
          <option value="fileSize:desc">Largest File</option>
        </select>
      </div>

      {/* Project List */}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : projects.length === 0 ? (
        <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-12 text-center">
          <FolderOpen className="w-10 h-10 text-[#A78BFA] mx-auto mb-3" />
          <h3 className="text-base font-semibold">No matching projects found</h3>
          <p className="text-xs text-[#55515E] dark:text-gray-400 mt-1">
            Upload a video from the Dashboard to create a new project.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((proj) => (
            <div
              key={proj._id}
              className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  {editingId === proj._id ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded-lg border border-[#A78BFA] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                      />
                      <button
                        onClick={() => handleRename(proj._id)}
                        className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="p-1.5 rounded-lg bg-gray-100 text-gray-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0 flex items-center gap-2">
                      <h3 className="text-base font-semibold text-[#19171D] dark:text-white truncate">
                        {proj.projectName}
                      </h3>
                      <button
                        onClick={() => {
                          setEditingId(proj._id);
                          setEditingName(proj.projectName);
                        }}
                        className="text-[#55515E] hover:text-[#A78BFA] shrink-0"
                        title="Rename project"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <StatusBadge status={proj.status} />
                </div>

                <p className="text-xs text-[#55515E] dark:text-gray-400 truncate mt-1">
                  {proj.originalFileName}
                </p>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#55515E] dark:text-gray-400">
                  <span>Duration: {formatDuration(proj.duration)}</span>
                  <span>Resolution: {proj.resolution?.label}</span>
                  <span>Size: {formatBytes(proj.fileSize)}</span>
                  <span>Outputs: {proj.outputCount || 0}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#55515E] dark:text-gray-500">
                  Uploaded {formatDate(proj.createdAt)}
                </p>
              </div>

              <div className="pt-3 border-t border-[#E8E7ED] dark:border-[#2E2B38] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigate(`/vocal-remover?projectId=${proj._id}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]"
                  >
                    <AudioWaveform className="w-3.5 h-3.5" />
                    Audio
                  </button>
                  <button
                    onClick={() => navigate(`/frame-extractor?projectId=${proj._id}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA]"
                  >
                    <Images className="w-3.5 h-3.5" />
                    Frames
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openOutputsModal(proj)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Outputs
                  </button>
                  <button
                    onClick={() => setDeleteTarget(proj)}
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                    title="Delete project and media"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Project & Media"
        message={`Are you sure you want to delete "${deleteTarget?.projectName}"? This will permanently remove the original video and all generated frames/audio outputs from storage.`}
        confirmLabel="Delete Project"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExportModal
        open={Boolean(exportTarget)}
        onClose={() => setExportTarget(null)}
        project={exportTarget}
        files={exportFiles}
      />
    </div>
  );
}
