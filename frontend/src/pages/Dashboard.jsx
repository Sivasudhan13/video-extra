import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AudioWaveform,
  Images,
  ArrowRight,
  FolderKanban,
  CheckCircle2,
  Activity,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { projectService } from '../services/studioService';
import VideoDropzone from '../components/upload/VideoDropzone';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSkeleton from '../components/common/LoadingSkeleton';
import { formatBytes, formatDuration, formatDate } from '../utils/formatters';

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [activeProject, setActiveProject] = useState(null);
  const [recentProjects, setRecentProjects] = useState([]);
  const [stats, setStats] = useState({
    totalProjects: 0,
    completedJobs: 0,
    activeJobs: 0,
    failedJobs: 0,
  });
  const [loadingProjects, setLoadingProjects] = useState(true);

  const loadDashboardData = async () => {
    try {
      const data = await projectService.list({ limit: 5, sortBy: 'createdAt', sortOrder: 'desc' });
      setRecentProjects(data.projects || []);
      if (data.stats) setStats(data.stats);
    } catch (_) {
      // Handled silently on initial load
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleProjectReady = (project) => {
    setActiveProject(project);
    loadDashboardData();
    refreshUser();
  };

  return (
    <div className="space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#19171D] dark:text-white">
            Welcome back, {user?.username}
          </h1>
          <p className="mt-1 text-sm text-[#55515E] dark:text-gray-400">
            Upload a video to isolate audio tracks or extract high-precision image frames.
          </p>
        </div>

        <button
          onClick={() => navigate('/projects')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-white dark:bg-[#19171D] border border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA] transition self-start"
        >
          <FolderKanban className="w-4 h-4 text-[#A78BFA]" />
          <span>View All Projects</span>
        </button>
      </div>

      {/* Processing Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          icon={FolderKanban}
          label="Total Projects"
          value={stats.totalProjects}
          accent="bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]"
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed Jobs"
          value={stats.completedJobs}
          accent="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
        />
        <StatCard
          icon={Activity}
          label="Active Jobs"
          value={stats.activeJobs}
          accent="bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400"
        />
      </div>

      {/* Video Upload Workspace */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#55515E] dark:text-gray-400">
          Video Upload Workspace
        </h2>
        <VideoDropzone
          activeProject={activeProject}
          onProjectReady={handleProjectReady}
          onClearProject={() => setActiveProject(null)}
        />
      </section>

      {/* Prominent Feature Cards */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#55515E] dark:text-gray-400">
          Studio Modules
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* CARD 1: VOCAL REMOVER */}
          <motion.div
            whileHover={{ y: -2 }}
            className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center">
                <AudioWaveform className="w-6 h-6" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-[#19171D] dark:text-white">
                Vocal Remover
              </h3>
              <p className="mt-1.5 text-sm text-[#55515E] dark:text-gray-400 leading-relaxed">
                Remove unwanted noise, isolate vocals, and separate background audio.
              </p>
            </div>
            <div className="mt-6">
              <button
                onClick={() =>
                  navigate(
                    activeProject ? `/vocal-remover?projectId=${activeProject._id}` : '/vocal-remover'
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>

          {/* CARD 2: FRAME EXTRACTOR */}
          <motion.div
            whileHover={{ y: -2 }}
            className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center">
                <Images className="w-6 h-6" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-[#19171D] dark:text-white">
                Frame Extractor
              </h3>
              <p className="mt-1.5 text-sm text-[#55515E] dark:text-gray-400 leading-relaxed">
                Extract high-quality images from any video.
              </p>
            </div>
            <div className="mt-6">
              <button
                onClick={() =>
                  navigate(
                    activeProject ? `/frame-extractor?projectId=${activeProject._id}` : '/frame-extractor'
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[#19171D] dark:bg-white text-white dark:text-[#19171D] hover:opacity-90 transition"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#55515E] dark:text-gray-400">
            Recent Projects
          </h2>
          <button
            onClick={() => navigate('/projects')}
            className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD] hover:underline"
          >
            See all
          </button>
        </div>

        {loadingProjects ? (
          <LoadingSkeleton rows={3} />
        ) : recentProjects.length === 0 ? (
          <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-8 text-center">
            <Clock className="w-8 h-8 text-[#A78BFA] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#19171D] dark:text-white">No projects yet</p>
            <p className="text-xs text-[#55515E] dark:text-gray-400 mt-1">
              Upload your first video above to begin processing.
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] divide-y divide-[#E8E7ED] dark:divide-[#2E2B38] overflow-hidden">
            {recentProjects.map((proj) => (
              <div
                key={proj._id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9FC] dark:hover:bg-[#211E28] transition"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#19171D] dark:text-white truncate">
                    {proj.projectName}
                  </p>
                  <p className="text-xs text-[#55515E] dark:text-gray-400 mt-0.5">
                    {formatDuration(proj.duration)} · {proj.resolution?.label} · {formatBytes(proj.fileSize)} · {formatDate(proj.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <StatusBadge status={proj.status} />
                  <button
                    onClick={() => navigate(`/frame-extractor?projectId=${proj._id}`)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA] transition"
                  >
                    Frames
                  </button>
                  <button
                    onClick={() => navigate(`/vocal-remover?projectId=${proj._id}`)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD] hover:opacity-90 transition"
                  >
                    Audio
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 flex items-center gap-4 shadow-xs">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${accent}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-xs font-medium text-[#55515E] dark:text-gray-400">{label}</p>
        <p className="text-2xl font-bold text-[#19171D] dark:text-white mt-0.5">{value}</p>
      </div>
    </div>
  );
}
