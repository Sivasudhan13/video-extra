import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AudioWaveform,
  VolumeX,
  Mic,
  Music,
  Download,
  Sparkles,
  AlertCircle,
  Loader2,
  XCircle,
  Sliders,
  Check,
  Archive,
} from 'lucide-react';
import {
  audioService,
  exportService,
  jobService,
  projectService,
} from '../services/studioService';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import VideoDropzone from '../components/upload/VideoDropzone';
import AudioWaveformCompare from '../components/audio/AudioWaveformCompare';
import ExportModal from '../components/export/ExportModal';
import StatusBadge from '../components/common/StatusBadge';
import { formatBytes } from '../utils/formatters';

const AUDIO_OPS = [
  {
    id: 'remove_noise',
    code: 'A',
    title: 'Remove Background Noise',
    desc: 'Reduce hiss, hum, and continuous ambient noise using FFmpeg FFT denoising.',
    icon: AudioWaveform,
    requiresAi: false,
  },
  {
    id: 'remove_vocals',
    code: 'B',
    title: 'Remove Vocals',
    desc: 'AI-powered vocal separation to remove singing/speech and keep instrumental.',
    icon: Mic,
    requiresAi: true,
  },
  {
    id: 'keep_vocals_only',
    code: 'C',
    title: 'Keep Vocals Only',
    desc: 'Extract the isolated vocal track using AI source separation.',
    icon: Sparkles,
    requiresAi: true,
  },
  {
    id: 'remove_background_music',
    code: 'D',
    title: 'Remove Background Music',
    desc: 'Preserve voice while reducing instrumental accompaniment via AI.',
    icon: Music,
    requiresAi: true,
  },
  {
    id: 'extract_original_audio',
    code: 'E',
    title: 'Extract Original Audio',
    desc: 'Extract the unmodified source audio track from the video.',
    icon: Download,
    requiresAi: false,
  },
  {
    id: 'remove_all_audio',
    code: 'F',
    title: 'Remove All Audio',
    desc: 'Create a completely muted video without any audio track.',
    icon: VolumeX,
    requiresAi: false,
  },
];

export default function VocalRemover() {
  const [searchParams, setSearchParams] = useSearchParams();
  const projectIdParam = searchParams.get('projectId');
  const { lastJobUpdate } = useSocket();
  const toast = useToast();

  const [project, setProject] = useState(null);
  const [recentProjects, setRecentProjects] = useState([]);
  const [capabilities, setCapabilities] = useState({
    vocalSeparation: { available: false, message: '' },
    supportedAudioFormats: ['mp3', 'wav'],
    supportedVideoFormats: ['mp4'],
  });

  const [selectedOps, setSelectedOps] = useState(['remove_noise']);
  const [noiseIntensity, setNoiseIntensity] = useState('medium');
  const [outputVideoFormat, setOutputVideoFormat] = useState('mp4');
  const [outputAudioFormat, setOutputAudioFormat] = useState('mp3');
  const [audioBitrate, setAudioBitrate] = useState('192k');
  const [preserveQuality, setPreserveQuality] = useState(true);
  const [preserveResolution, setPreserveResolution] = useState(true);
  const [recombineVideo, setRecombineVideo] = useState(true);
  const [outputFilename, setOutputFilename] = useState('');

  const [activeJob, setActiveJob] = useState(null);
  const [outputFiles, setOutputFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [originalAudioUrl, setOriginalAudioUrl] = useState(null);
  const [processedAudioUrl, setProcessedAudioUrl] = useState(null);
  const [audioTracks, setAudioTracks] = useState([]);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    audioService
      .getCapabilities()
      .then((data) => {
        setCapabilities({
          vocalSeparation: data.vocalSeparation,
          supportedAudioFormats: data.supportedAudioFormats || ['mp3', 'wav'],
          supportedVideoFormats: data.supportedVideoFormats || ['mp4'],
        });
      })
      .catch(() => {});

    projectService
      .list({ limit: 8 })
      .then((data) => setRecentProjects(data.projects || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!projectIdParam) return;
    projectService
      .getById(projectIdParam)
      .then((data) => {
        setProject(data.project);
        setOutputFilename(data.project.projectName || '');
      })
      .catch(() => toast.error('Could not load selected project.'));
  }, [projectIdParam]);

  // Listen to real-time Socket.IO job updates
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
      toast.success('Audio processing completed!');
      loadJobResults(lastJobUpdate.jobId);
    } else if (lastJobUpdate.status === 'failed') {
      toast.error(lastJobUpdate.errorMessage || 'Audio processing failed.');
    } else if (lastJobUpdate.status === 'cancelled') {
      toast.info('Audio processing cancelled.');
    }
  }, [lastJobUpdate]);

  const loadJobResults = async (jobId) => {
    try {
      const data = await audioService.getResults(jobId);
      const files = data.files || [];
      setOutputFiles(files);

      const audioCategories = [
        { category: 'original_audio', label: 'Original' },
        { category: 'processed_audio', label: 'Processed Audio' },
        { category: 'isolated_vocals', label: 'Vocals Only' },
        { category: 'instrumental_track', label: 'Instrumental' },
      ];

      const loadedTracks = [];
      for (const item of audioCategories) {
        const match = files.find((f) => f.category === item.category);
        if (match) {
          const url = await exportService.fetchFileBlobUrl(match._id).catch(() => null);
          if (url) {
            loadedTracks.push({
              key: item.category,
              label: item.label,
              url,
              file: match,
            });
            if (item.category === 'original_audio') setOriginalAudioUrl(url);
            if (item.category === 'processed_audio') setProcessedAudioUrl(url);
          }
        }
      }
      setAudioTracks(loadedTracks);
    } catch (_) {
      // Ignore
    }
  };

  const toggleOperation = (opId) => {
    const op = AUDIO_OPS.find((o) => o.id === opId);
    if (op?.requiresAi && !capabilities.vocalSeparation.available) {
      toast.error(capabilities.vocalSeparation.message);
      return;
    }

    setSelectedOps((prev) => {
      if (opId === 'remove_all_audio') {
        return prev.includes('remove_all_audio') ? [] : ['remove_all_audio'];
      }
      let next = prev.filter((id) => id !== 'remove_all_audio');
      if (next.includes(opId)) {
        return next.filter((id) => id !== opId);
      }
      // Prevent mutually exclusive vocal selections
      if (opId === 'remove_vocals') {
        next = next.filter((id) => id !== 'keep_vocals_only' && id !== 'remove_background_music');
      }
      if (opId === 'keep_vocals_only' || opId === 'remove_background_music') {
        next = next.filter((id) => id !== 'remove_vocals');
      }
      return [...next, opId];
    });
  };

  const handleContinue = async () => {
    if (!project) {
      toast.error('Please upload or select a video project first.');
      return;
    }
    if (!selectedOps.length) {
      toast.error('Select at least one audio processing operation.');
      return;
    }

    setSubmitting(true);
    setOutputFiles([]);
    setOriginalAudioUrl(null);
    setProcessedAudioUrl(null);
    setAudioTracks([]);

    try {
      const data = await audioService.process({
        projectId: project._id,
        operations: selectedOps,
        noiseIntensity,
        outputVideoFormat,
        outputAudioFormat,
        audioBitrate,
        preserveQuality,
        preserveResolution,
        recombineVideo,
        outputFilename,
      });
      setActiveJob(data.job);
      toast.info('Audio processing job queued.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start audio processing.');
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

  const isJobRunning =
    activeJob && ['queued', 'analyzing', 'processing', 'finalizing'].includes(activeJob.status);

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#19171D] dark:text-white">
            Customize Your Audio Processing
          </h1>
          <p className="mt-1 text-sm text-[#55515E] dark:text-gray-400">
            Clean background noise, extract audio tracks, mute video, or separate vocals.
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

      {/* Video Upload / Active Project */}
      <VideoDropzone
        activeProject={project}
        onProjectReady={(proj) => {
          setProject(proj);
          setOutputFilename(proj.projectName || '');
          setSearchParams({ projectId: proj._id });
        }}
        onClearProject={() => {
          setProject(null);
          setActiveJob(null);
          setOutputFiles([]);
          setSearchParams({});
        }}
      />

      {/* Vocal Separation Provider Status Banner */}
      {capabilities.vocalSeparation.message && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 ${
            capabilities.vocalSeparation.available
              ? 'bg-[#F3EEFF]/60 dark:bg-[#2A223D]/40 border-[#DDD6FE] dark:border-[#3D3159]'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70'
          }`}
        >
          <AlertCircle
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              capabilities.vocalSeparation.available
                ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          />
          <div
            className={`text-xs leading-relaxed ${
              capabilities.vocalSeparation.available
                ? 'text-[#19171D] dark:text-gray-200'
                : 'text-amber-900 dark:text-amber-200'
            }`}
          >
            <p className="font-semibold">
              {capabilities.vocalSeparation.available
                ? capabilities.vocalSeparation.mode === 'dsp'
                  ? 'Local DSP Vocal Separation Enabled (Options B, C, D Ready)'
                  : 'AI Vocal Separation Active'
                : 'Vocal Separation Provider Not Configured'}
            </p>
            <p className="mt-0.5 opacity-90">{capabilities.vocalSeparation.message}</p>
          </div>
        </div>
      )}

      {/* Operation Cards */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#19171D] dark:text-white">
          Select Audio Operations
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {AUDIO_OPS.map((op) => {
            const Icon = op.icon;
            const selected = selectedOps.includes(op.id);
            const disabled = op.requiresAi && !capabilities.vocalSeparation.available;

            return (
              <button
                key={op.id}
                type="button"
                onClick={() => toggleOperation(op.id)}
                className={`text-left p-4 rounded-2xl border transition-all relative ${
                  disabled
                    ? 'opacity-55 cursor-not-allowed bg-gray-50 dark:bg-[#15131A] border-[#E8E7ED] dark:border-[#2E2B38]'
                    : selected
                    ? 'bg-[#F3EEFF]/70 dark:bg-[#2A223D]/70 border-[#A78BFA] ring-1 ring-[#A78BFA]'
                    : 'bg-white dark:bg-[#19171D] border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="p-2 rounded-xl bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD]">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                      selected
                        ? 'bg-[#A78BFA] border-[#A78BFA] text-white'
                        : 'border-[#E8E7ED] dark:border-[#3A3646]'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </div>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-[#19171D] dark:text-white">
                  {op.code}. {op.title}
                </h3>
                <p className="mt-1 text-xs text-[#55515E] dark:text-gray-400 leading-relaxed">
                  {op.desc}
                </p>
                {disabled && (
                  <span className="mt-2 inline-block text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    Requires AI Provider Key
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Processing Settings */}
      <section className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Sliders className="w-4.5 h-4.5 text-[#A78BFA]" />
          <h2 className="text-base font-semibold text-[#19171D] dark:text-white">
            Processing Settings
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {selectedOps.includes('remove_noise') && (
            <div>
              <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                Noise Reduction Intensity
              </label>
              <select
                value={noiseIntensity}
                onChange={(e) => setNoiseIntensity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
              >
                <option value="low">Low (Gentle)</option>
                <option value="medium">Medium (Balanced)</option>
                <option value="high">High (Aggressive)</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Output Video Format
            </label>
            <select
              value={outputVideoFormat}
              onChange={(e) => setOutputVideoFormat(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm uppercase"
            >
              {capabilities.supportedVideoFormats.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Output Audio Format
            </label>
            <select
              value={outputAudioFormat}
              onChange={(e) => setOutputAudioFormat(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm uppercase"
            >
              {capabilities.supportedAudioFormats.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Audio Bitrate
            </label>
            <select
              value={audioBitrate}
              onChange={(e) => setAudioBitrate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
            >
              {['96k', '128k', '192k', '256k', '320k'].map((br) => (
                <option key={br} value={br}>
                  {br}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Output Filename
            </label>
            <input
              type="text"
              value={outputFilename}
              onChange={(e) => setOutputFilename(e.target.value)}
              placeholder="processed_output"
              className="w-full px-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preserveQuality}
              onChange={(e) => setPreserveQuality(e.target.checked)}
              className="accent-[#A78BFA] rounded"
            />
            <span>Preserve original video quality</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preserveResolution}
              onChange={(e) => setPreserveResolution(e.target.checked)}
              className="accent-[#A78BFA] rounded"
            />
            <span>Preserve original resolution</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={recombineVideo}
              onChange={(e) => setRecombineVideo(e.target.checked)}
              className="accent-[#A78BFA] rounded"
            />
            <span>Recombine processed audio with video</span>
          </label>
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          {isJobRunning && (
            <button
              type="button"
              onClick={handleCancelJob}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 hover:bg-rose-100 transition"
            >
              <XCircle className="w-4 h-4" />
              Cancel Job
            </button>
          )}
          <button
            type="button"
            onClick={handleContinue}
            disabled={submitting || isJobRunning || !project}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition disabled:opacity-60"
          >
            {submitting || isJobRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <span>Continue</span>
            )}
          </button>
        </div>
      </section>

      {/* Real-time Job Status */}
      {activeJob && (
        <section className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <StatusBadge status={activeJob.status} />
              <span className="text-sm font-medium text-[#19171D] dark:text-white">
                {activeJob.statusMessage}
              </span>
            </div>
            {typeof activeJob.progress === 'number' && (
              <span className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                {activeJob.progress}%
              </span>
            )}
          </div>

          {typeof activeJob.progress === 'number' ? (
            <div className="w-full h-2 bg-[#E8E7ED] dark:bg-[#2E2B38] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#A78BFA] transition-all duration-200 rounded-full"
                style={{ width: `${activeJob.progress}%` }}
              />
            </div>
          ) : isJobRunning ? (
            <div className="w-full h-2 bg-[#E8E7ED] dark:bg-[#2E2B38] rounded-full overflow-hidden">
              <div className="h-full w-1/3 bg-[#A78BFA] animate-pulse rounded-full" />
            </div>
          ) : null}

          {activeJob.errorMessage && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{activeJob.errorMessage}</p>
          )}
        </section>
      )}

      {/* Before/After Audio Waveform Preview & Volume Mixer */}
      {(audioTracks.length > 0 || originalAudioUrl || processedAudioUrl) && (
        <AudioWaveformCompare
          originalUrl={originalAudioUrl}
          processedUrl={processedAudioUrl}
          audioTracks={audioTracks}
        />
      )}

      {/* Output Downloads */}
      {outputFiles.length > 0 && (
        <section className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#19171D] dark:text-white">
              Processed Outputs
            </h3>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]"
            >
              <Archive className="w-4 h-4" />
              Export All as ZIP
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {outputFiles.map((file) => (
              <div
                key={file._id}
                className="p-4 rounded-xl bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#19171D] dark:text-white truncate">
                    {file.fileName}
                  </p>
                  <p className="text-xs text-[#55515E] dark:text-gray-400 mt-0.5 capitalize">
                    {file.category.replace(/_/g, ' ')} · {file.format.toUpperCase()} · {formatBytes(file.fileSize)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportService.downloadFile(file._id, file.fileName)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white shrink-0 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        files={outputFiles}
      />
    </div>
  );
}
