import { useEffect, useState, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Download,
  Loader2,
} from 'lucide-react';
import { exportService } from '../../services/studioService';
import { formatDuration } from '../../utils/formatters';

const SPEED_OPTIONS = [
  { label: '0.5s', ms: 500 },
  { label: '1s', ms: 1000 },
  { label: '1.5s', ms: 1500 },
  { label: '2s', ms: 2000 },
  { label: '3s', ms: 3000 },
  { label: '5s', ms: 5000 },
];

export default function FrameSlideshowModal({ open, onClose, frames = [] }) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [loop, setLoop] = useState(true);
  const [intervalMs, setIntervalMs] = useState(1500);
  const [urlCache, setUrlCache] = useState({});
  const cacheRef = useRef({});

  useEffect(() => {
    if (open) {
      setIndex(0);
      setDirection(1);
      setPlaying(true);
    }
  }, [open]);

  // Revoke cached blob URLs when modal closes
  useEffect(() => {
    if (!open) {
      Object.values(cacheRef.current).forEach((u) => URL.revokeObjectURL(u));
      cacheRef.current = {};
      setUrlCache({});
    }
  }, [open]);

  // Preload current + next 2 frames
  useEffect(() => {
    if (!open || !frames.length) return;
    let cancelled = false;

    const indicesToLoad = [index, (index + 1) % frames.length, (index + 2) % frames.length];
    indicesToLoad.forEach((idx) => {
      const frame = frames[idx];
      if (!frame || cacheRef.current[frame._id]) return;

      exportService
        .fetchFileBlobUrl(frame._id)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          cacheRef.current[frame._id] = url;
          setUrlCache((prev) => ({ ...prev, [frame._id]: url }));
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
  }, [open, index, frames]);

  // Auto-advance timer
  useEffect(() => {
    if (!open || !playing || frames.length <= 1) return;

    const timer = setInterval(() => {
      setDirection(1);
      setIndex((prev) => {
        if (prev + 1 >= frames.length) {
          if (loop) return 0;
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [open, playing, loop, intervalMs, frames.length]);

  if (!open || !frames.length) return null;

  const currentFrame = frames[index] || frames[0];
  const currentUrl = urlCache[currentFrame._id];

  const goPrev = () => {
    setDirection(-1);
    setIndex((prev) => (prev - 1 + frames.length) % frames.length);
  };

  const goNext = () => {
    setDirection(1);
    setIndex((prev) => (prev + 1) % frames.length);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-md text-white">
      {/* Top Bar */}
      <div className="px-4 sm:px-6 py-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#A78BFA]/20 text-[#C4B5FD] border border-[#A78BFA]/40">
            Slide {index + 1} / {frames.length}
          </span>
          <span className="text-xs sm:text-sm font-mono text-gray-300 truncate">
            Frame #{currentFrame.metadata?.frameNumber || index + 1} ·{' '}
            {currentFrame.metadata?.timestampFormatted ||
              formatDuration(currentFrame.metadata?.timestamp || 0)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportService.downloadFile(currentFrame._id, currentFrame.fileName)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/10 hover:bg-white/20 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download Frame</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
            aria-label="Close slideshow"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      {/* Main Sliding Stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden p-4 sm:p-8">
        <button
          type="button"
          onClick={goPrev}
          className="absolute left-3 sm:left-6 z-10 p-3 rounded-full bg-black/50 hover:bg-black/80 border border-white/15 transition"
          aria-label="Previous slide"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="w-full max-w-5xl h-full flex items-center justify-center relative">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={currentFrame._id}
              custom={direction}
              initial={{ opacity: 0, x: direction > 0 ? 80 : -80 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction > 0 ? -80 : 80 }}
              transition={{ duration: 0.32, ease: 'easeInOut' }}
              className="w-full h-full flex items-center justify-center"
            >
              {currentUrl ? (
                <img
                  src={currentUrl}
                  alt={currentFrame.fileName}
                  className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-gray-400">
                  <Loader2 className="w-8 h-8 animate-spin text-[#A78BFA]" />
                  <span className="text-xs">Loading frame...</span>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={goNext}
          className="absolute right-3 sm:right-6 z-10 p-3 rounded-full bg-black/50 hover:bg-black/80 border border-white/15 transition"
          aria-label="Next slide"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Bottom Controls */}
      <div className="px-4 sm:px-6 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 bg-black/60">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{playing ? 'Pause Slide' : 'Auto Slide'}</span>
          </button>

          <button
            type="button"
            onClick={() => setLoop((l) => !l)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition ${
              loop
                ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#C4B5FD]'
                : 'border-white/15 text-gray-400 hover:text-white'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Loop</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">Slide Speed:</span>
          <div className="inline-flex rounded-xl bg-white/10 p-1 gap-1">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.ms}
                type="button"
                onClick={() => setIntervalMs(opt.ms)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  intervalMs === opt.ms
                    ? 'bg-[#A78BFA] text-white'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
