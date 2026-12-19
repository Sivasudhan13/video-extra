import { useState, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  UploadCloud,
  FileVideo,
  X,
  RefreshCw,
  Film,
  Clock,
  Monitor,
  Cpu,
  Volume2,
  Gauge,
} from 'lucide-react';
import { videoService } from '../../services/studioService';
import { formatBytes, formatDuration } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

const ACCEPTED_EXTENSIONS = {
  'video/*': ['.mp4', '.avi', '.mkv', '.mov', '.webm', '.mpeg', '.mpg', '.m4v', '.3gp', '.wmv', '.flv'],
};

export default function VideoDropzone({ activeProject, onProjectReady, onClearProject }) {
  const toast = useToast();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [projectName, setProjectName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [thumbnailUrl, setThumbnailUrl] = useState(null);
  const abortRef = useRef(null);

  useEffect(() => {
    let active = true;
    let objUrl = null;
    if (activeProject?._id) {
      videoService
        .fetchProtectedBlobUrl(`/videos/${activeProject._id}/thumbnail`)
        .then((url) => {
          if (active) {
            objUrl = url;
            setThumbnailUrl(url);
          } else {
            URL.revokeObjectURL(url);
          }
        })
        .catch(() => setThumbnailUrl(null));
    } else {
      setThumbnailUrl(null);
    }
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [activeProject?._id]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleUpload = async (file, customName) => {
    setUploading(true);
    setUploadProgress(0);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const data = await videoService.upload(file, customName, {
        onProgress: (pct) => setUploadProgress(pct),
        signal: controller.signal,
      });
      toast.success('Video uploaded and validated via FFprobe.');
      onProjectReady(data.project);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        toast.info('Upload cancelled.');
      } else {
        const msg = err.response?.data?.message || 'Failed to upload video.';
        toast.error(msg);
        setSelectedFile(null);
        setPreviewUrl(null);
      }
    } finally {
      setUploading(false);
      abortRef.current = null;
    }
  };

  const onDrop = (acceptedFiles) => {
    const file = acceptedFiles[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    const base = file.name.replace(/\.[^/.]+$/, '');
    setProjectName(base);
    handleUpload(file, base);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_EXTENSIONS,
    multiple: false,
    disabled: uploading,
  });

  const cancelUpload = () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setProjectName('');
    setUploadProgress(0);
    onClearProject?.();
  };

  if (activeProject) {
    return (
      <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="lg:w-80 shrink-0">
            <div className="relative aspect-video rounded-xl overflow-hidden bg-[#19171D] border border-[#E8E7ED] dark:border-[#2E2B38]">
              {previewUrl ? (
                <video
                  src={previewUrl}
                  controls
                  className="w-full h-full object-contain"
                />
              ) : thumbnailUrl ? (
                <img
                  src={thumbnailUrl}
                  alt={activeProject.projectName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400">
                  <Film className="w-10 h-10" />
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD] mb-2">
                    <FileVideo className="w-3.5 h-3.5" />
                    Validated Media
                  </span>
                  <h3 className="text-lg font-semibold text-[#19171D] dark:text-white truncate">
                    {activeProject.projectName}
                  </h3>
                  <p className="text-xs text-[#55515E] dark:text-gray-400 truncate mt-0.5">
                    {activeProject.originalFileName}
                  </p>
                </div>

                <button
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] text-[#55515E] dark:text-gray-300 hover:bg-[#FAF9FC] dark:hover:bg-[#24212B] transition shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Replace Video
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <MetaItem icon={Clock} label="Duration" value={formatDuration(activeProject.duration)} />
                <MetaItem icon={Monitor} label="Resolution" value={activeProject.resolution?.label || 'Unknown'} />
                <MetaItem icon={Gauge} label="Frame Rate" value={`${activeProject.frameRate || 0} fps`} />
                <MetaItem icon={Cpu} label="Video Codec" value={(activeProject.videoCodec || 'unknown').toUpperCase()} />
                <MetaItem
                  icon={Volume2}
                  label="Audio Codec"
                  value={activeProject.hasAudio ? (activeProject.audioCodec || 'yes').toUpperCase() : 'No Audio'}
                />
                <MetaItem icon={FileVideo} label="File Size" value={formatBytes(activeProject.fileSize)} />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 shadow-xs">
      <div
        {...getRootProps()}
        className={`relative rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all cursor-pointer ${
          isDragActive
            ? 'border-[#A78BFA] bg-[#F3EEFF]/60 dark:bg-[#2A223D]/40'
            : 'border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA] bg-[#FAF9FC] dark:bg-[#141218]'
        } ${uploading ? 'pointer-events-none opacity-90' : ''}`}
      >
        <input {...getInputProps()} />

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F3EEFF] dark:bg-[#2A223D] flex items-center justify-center text-[#7C3AED] dark:text-[#C4B5FD] mb-4">
          <UploadCloud className="w-7 h-7" />
        </div>

        {uploading ? (
          <div className="max-w-md mx-auto space-y-3 pointer-events-auto">
            <p className="text-sm font-semibold text-[#19171D] dark:text-white">
              Uploading {selectedFile?.name}... ({uploadProgress}%)
            </p>
            <div className="w-full h-2.5 bg-[#E8E7ED] dark:bg-[#2E2B38] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#A78BFA] transition-all duration-200 rounded-full"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <span className="text-xs text-[#55515E] dark:text-gray-400">
                {uploadProgress === 100 ? 'Analyzing codecs with FFprobe...' : formatBytes(selectedFile?.size)}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cancelUpload();
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 hover:bg-rose-100 transition"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Upload
              </button>
            </div>
          </div>
        ) : (
          <>
            <h3 className="text-base font-semibold text-[#19171D] dark:text-white">
              {isDragActive ? 'Drop your video here' : 'Drag & drop your video, or click to browse'}
            </h3>
            <p className="mt-1.5 text-sm text-[#55515E] dark:text-gray-400">
              Supports MP4, AVI, MKV, MOV, WebM, MPEG, MPG, M4V, 3GP, WMV, and FLV
            </p>
            <button
              type="button"
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white shadow-xs transition"
            >
              Browse Video Files
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function MetaItem({ icon: Icon, label, value }) {
  return (
    <div className="p-2.5 rounded-xl bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#55515E] dark:text-gray-400">
        <Icon className="w-3.5 h-3.5 text-[#A78BFA]" />
        <span>{label}</span>
      </div>
      <p className="mt-1 text-xs font-semibold text-[#19171D] dark:text-white truncate">{value}</p>
    </div>
  );
}
