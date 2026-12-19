import { useRef, useState, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  SkipBack,
  SkipForward,
  Keyboard,
} from 'lucide-react';
import { formatDuration } from '../../utils/formatters';

export default function VideoPlayer({ src, duration = 0, onTimeUpdate, onUseCurrentTimestamp }) {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(duration || 0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMediaDuration(duration || 0);
  }, [duration]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, []);

  const seekBy = useCallback((delta) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
  }, []);

  const toggleMute = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-5);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(5);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekBy, toggleMute]);

  const handleSeek = (e) => {
    const next = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = next;
    }
    setCurrentTime(next);
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setMuted(val === 0);
    }
  };

  const handleFullscreen = () => {
    if (videoRef.current?.requestFullscreen) {
      videoRef.current.requestFullscreen();
    }
  };

  return (
    <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] overflow-hidden shadow-xs">
      <div className="relative bg-[#111015] aspect-video flex items-center justify-center">
        {src ? (
          <video
            ref={videoRef}
            src={src}
            onClick={togglePlay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => {
              if (e.target.duration && Number.isFinite(e.target.duration)) {
                setMediaDuration(e.target.duration);
              }
            }}
            onTimeUpdate={(e) => {
              const t = e.target.currentTime;
              setCurrentTime(t);
              onTimeUpdate?.(t);
            }}
            className="w-full h-full object-contain cursor-pointer"
          />
        ) : (
          <p className="text-sm text-gray-400">Loading video stream...</p>
        )}
      </div>

      {/* Custom Timeline & Controls */}
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#55515E] dark:text-gray-400 w-16">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={mediaDuration || 1}
            step={0.05}
            value={currentTime}
            onChange={handleSeek}
            className="flex-1 accent-[#A78BFA] cursor-pointer h-1.5"
          />
          <span className="text-xs font-mono text-[#55515E] dark:text-gray-400 w-16 text-right">
            {formatDuration(mediaDuration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => seekBy(-5)}
              className="p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] hover:bg-[#FAF9FC] dark:hover:bg-[#24212B] transition"
              title="Back 5s (J / Left)"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="p-2.5 rounded-xl bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition"
              title="Play/Pause (Space / K)"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => seekBy(5)}
              className="p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] hover:bg-[#FAF9FC] dark:hover:bg-[#24212B] transition"
              title="Forward 5s (L / Right)"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 ml-2">
              <button
                type="button"
                onClick={toggleMute}
                className="p-1.5 text-[#55515E] dark:text-gray-300 hover:text-[#19171D] dark:hover:text-white"
                title="Mute (M)"
              >
                {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-20 accent-[#A78BFA] cursor-pointer h-1.5"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onUseCurrentTimestamp && (
              <button
                type="button"
                onClick={() => onUseCurrentTimestamp(Math.round(currentTime * 100) / 100)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD] hover:opacity-90 transition"
              >
                Use {formatDuration(currentTime)}
              </button>
            )}
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-[#55515E] dark:text-gray-400 px-2">
              <Keyboard className="w-3.5 h-3.5" /> Space / J / L / M
            </span>
            <button
              type="button"
              onClick={handleFullscreen}
              className="p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] hover:bg-[#FAF9FC] dark:hover:bg-[#24212B] transition"
              title="Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
