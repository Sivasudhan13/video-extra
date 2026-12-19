import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, ArrowLeftRight } from 'lucide-react';
import { formatDuration } from '../../utils/formatters';

function WaveformCanvas({ audioUrl, accentColor = '#A78BFA' }) {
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
      const barHeight = Math.max(4, peak * (height - 8));
      const x = idx * barWidth + 1;
      const y = (height - barHeight) / 2;
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(2, barWidth - 2), barHeight, 2);
      ctx.fill();
    });
  }, [peaks, accentColor]);

  return <canvas ref={canvasRef} width={480} height={64} className="w-full h-16 rounded-lg" />;
}

export default function AudioWaveformCompare({ originalUrl, processedUrl }) {
  const [activeTrack, setActiveTrack] = useState(processedUrl ? 'processed' : 'original');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef(null);

  const currentSrc = activeTrack === 'processed' && processedUrl ? processedUrl : originalUrl;

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
  }, [currentSrc]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleVolume = (e) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    if (audioRef.current) audioRef.current.volume = v;
  };

  if (!originalUrl && !processedUrl) return null;

  return (
    <div className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-[#19171D] dark:text-white flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#A78BFA]" />
            Before / After Audio Comparison
          </h4>
          <p className="text-xs text-[#55515E] dark:text-gray-400">
            Switch between original and processed audio waveforms
          </p>
        </div>

        <div className="inline-flex rounded-xl p-1 bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
          <button
            type="button"
            disabled={!originalUrl}
            onClick={() => setActiveTrack('original')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTrack === 'original'
                ? 'bg-white dark:bg-[#19171D] text-[#19171D] dark:text-white shadow-xs'
                : 'text-[#55515E] dark:text-gray-400 disabled:opacity-40'
            }`}
          >
            Original Audio
          </button>
          <button
            type="button"
            disabled={!processedUrl}
            onClick={() => setActiveTrack('processed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTrack === 'processed'
                ? 'bg-[#A78BFA] text-white shadow-xs'
                : 'text-[#55515E] dark:text-gray-400 disabled:opacity-40'
            }`}
          >
            Processed Audio
          </button>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#141218] border border-[#E8E7ED] dark:border-[#2E2B38]">
        <WaveformCanvas
          audioUrl={currentSrc}
          accentColor={activeTrack === 'processed' ? '#8B5CF6' : '#94A3B8'}
        />
      </div>

      <audio
        ref={audioRef}
        src={currentSrc || undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.target.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.target.currentTime || 0)}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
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

        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[#55515E] dark:text-gray-400" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={handleVolume}
            className="w-24 accent-[#A78BFA] cursor-pointer h-1.5"
          />
        </div>
      </div>
    </div>
  );
}
