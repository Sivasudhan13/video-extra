import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, ArrowLeftRight, Download, Loader2 } from 'lucide-react';
import { formatDuration } from '../../utils/formatters';
import { audioService } from '../../services/studioService';
import { useToast } from '../../context/ToastContext';

function WaveformCanvas({ audioUrl, accentColor = '#A78BFA', gainMultiplier = 1 }) {
  const canvasRef = useRef(null);
  const [peaks, setPeaks] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!audioUrl) {
      setPeaks([]);
      return;
    }

    (async () => {
      try {
        const res = await fetch(audioUrl);
        const buf = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(buf);
        const channel = decoded.getChannelData(0);
        const barCount = 72;
        const step = Math.max(1, Math.floor(channel.length / barCount));
        const computed = [];
        for (let i = 0; i < barCount; i += 1) {
          let max = 0;
          const start = i * step;
          for (let j = 0; j < step && start + j < channel.length; j += 1) {
            const val = Math.abs(channel[start + j]);
            if (val > max) max = val;
          }
          computed.push(max);
        }
        if (!cancelled) setPeaks(computed);
        await ctx.close().catch(() => {});
      } catch (_) {
        if (!cancelled) setPeaks([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    if (!peaks.length) {
      ctx.fillStyle = '#E8E7ED';
      ctx.fillRect(0, height / 2 - 1, width, 2);
      return;
    }

    const barWidth = width / peaks.length;
    peaks.forEach((peak, idx) => {
      const scaled = Math.min(1, peak * gainMultiplier);
      const barHeight = Math.max(3, scaled * (height - 8));
      const x = idx * barWidth + 1;
      const y = (height - barHeight) / 2;
      ctx.fillStyle = gainMultiplier === 0 ? '#9CA3AF' : accentColor;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(2, barWidth - 2), barHeight, 2);
      ctx.fill();
    });
  }, [peaks, accentColor, gainMultiplier]);

  return <canvas ref={canvasRef} width={480} height={64} className="w-full h-16 rounded-lg" />;
}

const VOLUME_PRESETS = [
  { label: 'Off', value: 0 },
  { label: '25%', value: 0.25 },
  { label: '50%', value: 0.5 },
  { label: '75%', value: 0.75 },
  { label: '100%', value: 1 },
  { label: '150%', value: 1.5 },
];

export default function AudioWaveformCompare({
  originalUrl,
  processedUrl,
  processedFile = null,
  audioTracks = [],
}) {
  const toast = useToast();
  const [selectedTrackKey, setSelectedTrackKey] = useState('processed');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(1); // 0 to 2.0
  const [lastNonZeroVolume, setLastNonZeroVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [downloadingAdjusted, setDownloadingAdjusted] = useState(false);
  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const gainNodeRef = useRef(null);

  const availableTracks =
    audioTracks.length > 0
      ? audioTracks
      : [
          ...(originalUrl ? [{ key: 'original', label: 'Original Audio', url: originalUrl, file: null }] : []),
          ...(processedUrl
            ? [{ key: 'processed', label: 'Processed Audio', url: processedUrl, file: processedFile }]
            : []),
        ];

  const activeTrack =
    availableTracks.find((t) => t.key === selectedTrackKey) ||
    availableTracks[availableTracks.length - 1] ||
    null;

  const currentSrc = activeTrack?.url || null;

  useEffect(() => {
    if (audioTracks.length > 0) {
      const preferred =
        audioTracks.find((t) => t.key === 'processed_audio') ||
        audioTracks.find((t) => t.key === 'isolated_vocals') ||
        audioTracks[audioTracks.length - 1];
      if (preferred) setSelectedTrackKey(preferred.key);
    } else if (processedUrl) {
      setSelectedTrackKey('processed');
    } else if (originalUrl) {
      setSelectedTrackKey('original');
    }
  }, [processedUrl, originalUrl, audioTracks.length]);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
  }, [currentSrc]);

  // Apply real-time gain (0..200%) via Web Audio GainNode
  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = volume;
    } else if (audioRef.current) {
      audioRef.current.volume = Math.min(1, volume);
      audioRef.current.muted = volume === 0;
    }
  }, [volume]);

  const ensureAudioGraph = () => {
    if (gainNodeRef.current || !audioRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioRef.current);
      const gainNode = ctx.createGain();
      gainNode.gain.value = volume;
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      audioCtxRef.current = ctx;
      gainNodeRef.current = gainNode;
    } catch (_) {
      // Fallback to native audio element volume if AudioContext fails
    }
  };

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const updateVolume = (val) => {
    const clamped = Math.min(2, Math.max(0, Number(val)));
    if (clamped > 0) setLastNonZeroVolume(clamped);
    setVolume(clamped);
  };

  const toggleMute = () => {
    if (volume === 0) {
      setVolume(lastNonZeroVolume || 1);
    } else {
      setLastNonZeroVolume(volume);
      setVolume(0);
    }
  };

  const handleDownloadAdjusted = async () => {
    if (!activeTrack?.file?._id) {
      toast.error('Select a processed audio track to download.');
      return;
    }
    setDownloadingAdjusted(true);
    try {
      await audioService.downloadAdjustedVolume(
        activeTrack.file._id,
        volume,
        activeTrack.file.fileName
      );
      toast.success(
        volume === 0
          ? 'Muted audio downloaded.'
          : `Audio downloaded at ${Math.round(volume * 100)}% volume.`
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to adjust and download audio.');
    } finally {
      setDownloadingAdjusted(false);
    }
  };

  if (!availableTracks.length) return null;

  return (
    <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-[#19171D] dark:text-white flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#A78BFA]" />
            Audio Preview & Volume Adjustment
          </h4>
          <p className="text-xs text-[#55515E] dark:text-gray-400">
            Adjust volume, mute, preview waveforms, and download the adjusted audio
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl p-1 bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38] gap-1">
          {availableTracks.map((track) => (
            <button
              key={track.key}
              type="button"
              onClick={() => setSelectedTrackKey(track.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                activeTrack?.key === track.key
                  ? 'bg-[#A78BFA] text-white shadow-xs'
                  : 'text-[#55515E] dark:text-gray-400 hover:text-[#19171D] dark:hover:text-white'
              }`}
            >
              {track.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#141218] border border-[#E8E7ED] dark:border-[#2E2B38]">
        <WaveformCanvas
          audioUrl={currentSrc}
          accentColor={activeTrack?.key === 'original' || activeTrack?.key === 'original_audio' ? '#94A3B8' : '#8B5CF6'}
          gainMultiplier={volume}
        />
      </div>

      <audio
        ref={audioRef}
        src={currentSrc || undefined}
        crossOrigin="anonymous"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.target.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.target.currentTime || 0)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!currentSrc}
            className="p-2.5 rounded-xl bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition disabled:opacity-50"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <span className="text-xs font-mono text-[#55515E] dark:text-gray-400">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
        </div>

        {/* Volume Adjustment Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={toggleMute}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
              volume === 0
                ? 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800'
                : 'border-[#E8E7ED] dark:border-[#2E2B38] text-[#55515E] dark:text-gray-300 hover:border-[#A78BFA]'
            }`}
            title={volume === 0 ? 'Unmute' : 'Volume Off (Mute)'}
          >
            {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{Math.round(volume * 100)}%</span>
          </button>

          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={volume}
            onChange={(e) => updateVolume(e.target.value)}
            className="w-28 sm:w-32 accent-[#A78BFA] cursor-pointer h-1.5"
          />

          <div className="hidden md:flex items-center gap-1">
            {VOLUME_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => updateVolume(preset.value)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition ${
                  Math.abs(volume - preset.value) < 0.01
                    ? 'bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]'
                    : 'text-[#55515E] dark:text-gray-400 hover:bg-[#FAF9FC] dark:hover:bg-[#24212B]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {activeTrack?.file?._id && (
            <button
              type="button"
              onClick={handleDownloadAdjusted}
              disabled={downloadingAdjusted}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition disabled:opacity-60"
            >
              {downloadingAdjusted ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                {downloadingAdjusted
                  ? 'Rendering...'
                  : volume === 0
                  ? 'Download Muted'
                  : `Download (${Math.round(volume * 100)}%)`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
