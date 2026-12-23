import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Images,
  Download,
  Trash2,
  CheckSquare,
  Square,
  Loader2,
  XCircle,
  Search,
  Archive,
  ChevronLeft,
  ChevronRight,
  Play,
} from 'lucide-react';
import {
  frameService,
  exportService,
  jobService,
  projectService,
  videoService,
} from '../services/studioService';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import VideoDropzone from '../components/upload/VideoDropzone';
import VideoPlayer from '../components/video/VideoPlayer';
import ExportModal from '../components/export/ExportModal';
import FrameSlideshowModal from '../components/frames/FrameSlideshowModal';
import StatusBadge from '../components/common/StatusBadge';
import { formatBytes, formatDuration, parseTimestampInput } from '../utils/formatters';

const INTERVAL_PRESETS = [
  { label: 'Every 0.1s', value: 0.1 },
  { label: 'Every 0.25s', value: 0.25 },
  { label: 'Every 0.5s', value: 0.5 },
  { label: 'Every 1s', value: 1 },
  { label: 'Every 2s', value: 2 },
  { label: 'Every 3s', value: 3 },
  { label: 'Every 5s', value: 5 },
  { label: 'Every 10s', value: 10 },
  { label: 'Every 15s', value: 15 },
  { label: 'Every 30s', value: 30 },
];

function FrameCard({ frame, selected, onToggle }) {
  const [thumbUrl, setThumbUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let url = null;
    exportService
      .fetchFileBlobUrl(frame._id)
      .then((u) => {
        if (active) {
          url = u;
          setThumbUrl(u);
        } else {
          URL.revokeObjectURL(u);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [frame._id]);

  return (
    <div
      className={`group rounded-2xl border overflow-hidden bg-white dark:bg-[#19171D] transition-all ${
        selected
          ? 'border-[#A78BFA] ring-2 ring-[#A78BFA]/40'
          : 'border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA]'
      }`}
    >
      <div
        onClick={() => onToggle(frame._id)}
        className="relative aspect-video bg-[#141218] cursor-pointer overflow-hidden"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={frame.fileName}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-500">
            <Images className="w-6 h-6 animate-pulse" />
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle(frame._id);
          }}
          className="absolute top-2 left-2 p-1 rounded-lg bg-black/55 text-white backdrop-blur-xs"
        >
          {selected ? (
            <CheckSquare className="w-4 h-4 text-[#A78BFA]" />
          ) : (
            <Square className="w-4 h-4" />
          )}
        </button>

        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/65 text-white font-mono text-[11px] backdrop-blur-xs">
          {frame.metadata?.timestampFormatted || formatDuration(frame.metadata?.timestamp || 0)}
        </span>
      </div>

      <div className="p-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#19171D] dark:text-white truncate">
            Frame #{frame.metadata?.frameNumber || '—'}
          </p>
          <p className="text-[11px] text-[#55515E] dark:text-gray-400">
            {formatBytes(frame.fileSize)} · {frame.format.toUpperCase()}
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportService.downloadFile(frame._id, frame.fileName)}
          className="p-2 rounded-xl bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD] hover:opacity-90 transition shrink-0"
          title="Download frame"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function FrameExtractor() {
  const [searchParams, setSearchParams] = useSearchParams();
  const projectIdParam = searchParams.get('projectId');
  const { lastJobUpdate } = useSocket();
  const toast = useToast();

  const [project, setProject] = useState(null);
  const [recentProjects, setRecentProjects] = useState([]);
  const [videoSrc, setVideoSrc] = useState(null);

  const [mode, setMode] = useState('interval'); // 'interval' | 'timestamp'
  const [intervalPreset, setIntervalPreset] = useState('1');
  const [customInterval, setCustomInterval] = useState('2');
  const [specificTimestampInput, setSpecificTimestampInput] = useState('0');
  const [rangeMode, setRangeMode] = useState('full'); // 'full' | 'segment'
  const [startTimeInput, setStartTimeInput] = useState('0');
  const [endTimeInput, setEndTimeInput] = useState('');

  const [imageFormat, setImageFormat] = useState('jpg');
  const [quality, setQuality] = useState(85);
  const [resolutionPreset, setResolutionPreset] = useState('original');
  const [maxWidth, setMaxWidth] = useState('');
  const [maxHeight, setMaxHeight] = useState('');
  const [compress, setCompress] = useState(true);
  const [filenamePrefix, setFilenamePrefix] = useState('frame');
  const [startNumber, setStartNumber] = useState(1);

  const [activeJob, setActiveJob] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [frames, setFrames] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [selectedIds, setSelectedIds] = useState([]);
  const [timestampFilter, setTimestampFilter] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [slideshowOpen, setSlideshowOpen] = useState(false);

  useEffect(() => {
    projectService
      .list({ limit: 8 })
      .then((d) => setRecentProjects(d.projects || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!projectIdParam) return;
    let active = true;
    let streamObjUrl = null;

    projectService
      .getById(projectIdParam)
      .then((data) => {
        if (!active) return;
        setProject(data.project);
        setEndTimeInput(String(data.project.duration || ''));

        videoService
          .fetchProtectedBlobUrl(`/videos/${data.project._id}/stream`)
          .then((url) => {
            if (active) {
              streamObjUrl = url;
              setVideoSrc(url);
            } else {
              URL.revokeObjectURL(url);
            }
          })
          .catch(() => {});
      })
      .catch(() => toast.error('Could not load selected project.'));

    return () => {
      active = false;
      if (streamObjUrl) URL.revokeObjectURL(streamObjUrl);
    };
  }, [projectIdParam]);

  useEffect(() => {
    if (!lastJobUpdate || !activeJob || lastJobUpdate.jobId !== activeJob._id) return;

    setActiveJob((prev) => ({
      ...prev,
      status: lastJobUpdate.status,
      progress: lastJobUpdate.progress,
      statusMessage: lastJobUpdate.statusMessage,
      errorMessage: lastJobUpdate.errorMessage,
    }));

    if (lastJobUpdate.status === 'completed') {
      toast.success('Frames extracted successfully!');
      loadFramesPage(lastJobUpdate.jobId, 1);
    } else if (lastJobUpdate.status === 'failed') {
      toast.error(lastJobUpdate.errorMessage || 'Frame extraction failed.');
    } else if (lastJobUpdate.status === 'cancelled') {
      toast.info('Frame extraction cancelled.');
    }
  }, [lastJobUpdate]);

  const loadFramesPage = async (jobId, page = 1) => {
    try {
      const data = await frameService.getResults(jobId, page, 36);
      setFrames(data.frames || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (_) {
      // Ignore
    }
  };

  const handleExtract = async () => {
    if (!project) {
      toast.error('Please upload or select a video project first.');
      return;
    }

    const intervalSeconds =
      intervalPreset === 'custom' ? parseFloat(customInterval) : parseFloat(intervalPreset);

    if (mode === 'interval' && (!Number.isFinite(intervalSeconds) || intervalSeconds < 0.1)) {
      toast.error('Please enter a valid interval (at least 0.1 seconds).');
      return;
    }

    const specificTs = parseTimestampInput(specificTimestampInput);
    if (mode === 'timestamp' && specificTs === null) {
      toast.error('Please enter a valid timestamp (seconds or HH:MM:SS).');
      return;
    }

    const startTime = rangeMode === 'segment' ? parseTimestampInput(startTimeInput) ?? 0 : 0;
    const endTime =
      rangeMode === 'segment' && endTimeInput.trim()
        ? parseTimestampInput(endTimeInput)
        : null;

    if (rangeMode === 'segment' && endTime !== null && endTime <= startTime) {
      toast.error('End time must be greater than start time.');
      return;
    }

    setSubmitting(true);
    setFrames([]);
    setSelectedIds([]);

    try {
      const data = await frameService.extract({
        projectId: project._id,
        mode,
        intervalSeconds,
        specificTimestamp: specificTs ?? 0,
        startTime,
        endTime,
        imageFormat,
        quality,
        resolutionPreset,
        maxWidth: resolutionPreset === 'custom' && maxWidth ? Number(maxWidth) : null,
        maxHeight: resolutionPreset === 'custom' && maxHeight ? Number(maxHeight) : null,
        compress,
        filenamePrefix,
        startNumber: Number(startNumber) || 1,
      });
      setActiveJob(data.job);
      toast.info('Frame extraction job queued.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start frame extraction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async () => {
    if (!activeJob) return;
    try {
      const res = await jobService.cancel(activeJob._id);
      setActiveJob(res.job);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not cancel job.');
    }
  };

  const filteredFrames = useMemo(() => {
    if (!timestampFilter.trim()) return frames;
    const q = timestampFilter.trim().toLowerCase();
    return frames.filter(
      (f) =>
        (f.metadata?.timestampFormatted || '').toLowerCase().includes(q) ||
        String(f.metadata?.frameNumber || '').includes(q)
    );
  }, [frames, timestampFilter]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAll = () => setSelectedIds(filteredFrames.map((f) => f._id));
  const deselectAll = () => setSelectedIds([]);

  const handleDeleteSelected = async () => {
    if (!selectedIds.length) return;
    try {
      await exportService.deleteFiles(selectedIds);
      setFrames((prev) => prev.filter((f) => !selectedIds.includes(f._id)));
      setSelectedIds([]);
      toast.success('Selected frames deleted from project.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete selected frames.');
    }
  };

  const isJobRunning =
    activeJob && ['queued', 'analyzing', 'processing', 'finalizing'].includes(activeJob.status);

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#19171D] dark:text-white">
            Extract Frames From Your Video
          </h1>
          <p className="mt-1 text-sm text-[#55515E] dark:text-gray-400">
            Capture high-resolution stills at exact intervals or timestamps.
          </p>
        </div>

        {recentProjects.length > 0 && !project && (
          <select
            onChange={(e) => {
              if (e.target.value) setSearchParams({ projectId: e.target.value });
            }}
            defaultValue=""
            className="px-3.5 py-2 rounded-xl text-sm bg-white dark:bg-[#19171D] border border-[#E8E7ED] dark:border-[#2E2B38]"
          >
            <option value="" disabled>
              Load recent project...
            </option>
            {recentProjects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.projectName}
              </option>
            ))}
          </select>
        )}
      </div>

      {!project ? (
        <VideoDropzone
          activeProject={null}
          onProjectReady={(proj) => setSearchParams({ projectId: proj._id })}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Video Preview */}
            <div className="lg:col-span-7 space-y-4">
              <VideoPlayer
                src={videoSrc}
                duration={project.duration}
                onUseCurrentTimestamp={(t) => {
                  setMode('timestamp');
                  setSpecificTimestampInput(String(t));
                  toast.info(`Timestamp set to ${formatDuration(t)}`);
                }}
              />
              <div className="flex items-center justify-between text-xs text-[#55515E] dark:text-gray-400 px-1">
                <span>
                  Project: <strong className="text-[#19171D] dark:text-white">{project.projectName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setProject(null);
                    setVideoSrc(null);
                    setFrames([]);
                    setSearchParams({});
                  }}
                  className="text-[#7C3AED] dark:text-[#C4B5FD] hover:underline font-medium"
                >
                  Change Video
                </button>
              </div>
            </div>

            {/* Extraction Settings */}
            <div className="lg:col-span-5 bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 space-y-5">
              <div className="flex rounded-xl p-1 bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
                <button
                  type="button"
                  onClick={() => setMode('interval')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                    mode === 'interval'
                      ? 'bg-[#A78BFA] text-white'
                      : 'text-[#55515E] dark:text-gray-400'
                  }`}
                >
                  Interval Extraction
                </button>
                <button
                  type="button"
                  onClick={() => setMode('timestamp')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                    mode === 'timestamp'
                      ? 'bg-[#A78BFA] text-white'
                      : 'text-[#55515E] dark:text-gray-400'
                  }`}
                >
                  Specific Timestamp
                </button>
              </div>

              {mode === 'interval' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                      Extraction Interval
                    </label>
                    <select
                      value={intervalPreset}
                      onChange={(e) => setIntervalPreset(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                    >
                      {INTERVAL_PRESETS.map((opt) => (
                        <option key={opt.value} value={String(opt.value)}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="custom">Custom interval (seconds)</option>
                    </select>
                  </div>

                  {intervalPreset === 'custom' && (
                    <div>
                      <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                        Custom Interval (seconds)
                      </label>
                      <input
                        type="number"
                        min={0.1}
                        step={0.1}
                        value={customInterval}
                        onChange={(e) => setCustomInterval(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                      Video Range
                    </label>
                    <div className="flex gap-3 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={rangeMode === 'full'}
                          onChange={() => setRangeMode('full')}
                          className="accent-[#A78BFA]"
                        />
                        Entire video
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={rangeMode === 'segment'}
                          onChange={() => setRangeMode('segment')}
                          className="accent-[#A78BFA]"
                        />
                        Selected segment
                      </label>
                    </div>
                  </div>

                  {rangeMode === 'segment' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#55515E] dark:text-gray-400 mb-1">
                          Start (s or HH:MM:SS)
                        </label>
                        <input
                          type="text"
                          value={startTimeInput}
                          onChange={(e) => setStartTimeInput(e.target.value)}
                          placeholder="00:00"
                          className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#55515E] dark:text-gray-400 mb-1">
                          End (s or HH:MM:SS)
                        </label>
                        <input
                          type="text"
                          value={endTimeInput}
                          onChange={(e) => setEndTimeInput(e.target.value)}
                          placeholder={String(project.duration)}
                          className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                    Timestamp (seconds or HH:MM:SS)
                  </label>
                  <input
                    type="text"
                    value={specificTimestampInput}
                    onChange={(e) => setSpecificTimestampInput(e.target.value)}
                    placeholder="e.g. 12.5 or 00:01:15"
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                    Image Format
                  </label>
                  <select
                    value={imageFormat}
                    onChange={(e) => setImageFormat(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm uppercase"
                  >
                    {['png', 'jpg', 'jpeg', 'webp'].map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                    Output Resolution
                  </label>
                  <select
                    value={resolutionPreset}
                    onChange={(e) => setResolutionPreset(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                  >
                    <option value="original">Original</option>
                    <option value="1080p">1080p</option>
                    <option value="720p">720p</option>
                    <option value="custom">Custom Max</option>
                  </select>
                </div>
              </div>

              {resolutionPreset === 'custom' && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    placeholder="Max Width (px)"
                    value={maxWidth}
                    onChange={(e) => setMaxWidth(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Max Height (px)"
                    value={maxHeight}
                    onChange={(e) => setMaxHeight(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1">
                  <span className="text-[#55515E] dark:text-gray-400">Image Quality</span>
                  <span className="text-[#7C3AED] dark:text-[#C4B5FD]">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-[#A78BFA] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1">
                    Filename Prefix
                  </label>
                  <input
                    type="text"
                    value={filenamePrefix}
                    onChange={(e) => setFilenamePrefix(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1">
                    Start Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={startNumber}
                    onChange={(e) => setStartNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={compress}
                  onChange={(e) => setCompress(e.target.checked)}
                  className="accent-[#A78BFA] rounded"
                />
                <span>Enable Sharp image compression</span>
              </label>

              <div className="pt-2 flex items-center gap-3">
                {isJobRunning && (
                  <button
                    type="button"
                    onClick={handleCancelJob}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                  >
                    <XCircle className="w-4 h-4" />
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExtract}
                  disabled={submitting || isJobRunning}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition disabled:opacity-60"
                >
                  {submitting || isJobRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Extracting...</span>
                    </>
                  ) : (
                    <span>Extract Frames</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Job Progress */}
          {activeJob && (
            <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={activeJob.status} />
                  <span className="text-sm font-medium">{activeJob.statusMessage}</span>
                </div>
                {typeof activeJob.progress === 'number' && (
                  <span className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                    {activeJob.progress}%
                  </span>
                )}
              </div>
              {typeof activeJob.progress === 'number' && (
                <div className="w-full h-2 bg-[#E8E7ED] dark:bg-[#2E2B38] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#A78BFA] transition-all duration-200 rounded-full"
                    style={{ width: `${activeJob.progress}%` }}
                  />
                </div>
              )}
              {activeJob.errorMessage && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{activeJob.errorMessage}</p>
              )}
            </div>
          )}

          {/* Frame Gallery */}
          {frames.length > 0 && (
            <section className="space-y-4">
              <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    Extracted Frames ({pagination.total})
                  </span>
                  <div className="relative ml-2">
                    <Search className="w-3.5 h-3.5 text-[#55515E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={timestampFilter}
                      onChange={(e) => setTimestampFilter(e.target.value)}
                      placeholder="Search timestamp or #..."
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSlideshowOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#A78BFA] hover:bg-[#8B5CF6] text-white shadow-xs transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Slide
                  </button>
                  <button
                    type="button"
                    onClick={selectAll}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:bg-[#FAF9FC] dark:hover:bg-[#24212B]"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={deselectAll}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:bg-[#FAF9FC] dark:hover:bg-[#24212B]"
                  >
                    Deselect All
                  </button>
                  {selectedIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setExportOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#A78BFA] text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Selected ({selectedIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteSelected}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds([]);
                      setExportOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Download All ZIP
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredFrames.map((frame) => (
                  <FrameCard
                    key={frame._id}
                    frame={frame}
                    selected={selectedIds.includes(frame._id)}
                    onToggle={toggleSelect}
                  />
                ))}
              </div>

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => loadFramesPage(activeJob._id, pagination.page - 1)}
                    className="p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-medium">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => loadFramesPage(activeJob._id, pagination.page + 1)}
                    className="p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        files={frames}
        selectedIds={selectedIds}
      />

      <FrameSlideshowModal
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        frames={filteredFrames}
      />
    </div>
  );
}
