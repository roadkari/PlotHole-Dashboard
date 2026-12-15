import React, { useCallback } from 'react';
import { Play, Pause, SkipBack, SkipForward, Clock } from 'lucide-react';
import type { PlaybackState } from '../../types';

interface TimelineSliderProps {
  playbackState: PlaybackState;
  setPlaybackState: React.Dispatch<React.SetStateAction<PlaybackState>>;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10];

/** Format a Unix epoch (seconds) into "MMM DD, YYYY · HH:MM" */
function formatEpoch(epoch: number): string {
  const d = new Date(epoch * 1000);
  return (
    d.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    }) +
    ' · ' +
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  );
}

function pct(current: number, min: number, max: number): number {
  if (max === min) return 0;
  return ((current - min) / (max - min)) * 100;
}

export const TimelineSlider: React.FC<TimelineSliderProps> = ({
  playbackState,
  setPlaybackState,
}) => {
  const { isPlaying, currentTimestamp, minTimestamp, maxTimestamp, speedMultiplier } = playbackState;

  const togglePlay = useCallback(() => {
    setPlaybackState(prev => {
      // If we're at the end and user hits play, restart from the beginning
      const reset =
        !prev.isPlaying && prev.currentTimestamp >= prev.maxTimestamp
          ? { currentTimestamp: prev.minTimestamp }
          : {};
      return { ...prev, ...reset, isPlaying: !prev.isPlaying };
    });
  }, [setPlaybackState]);

  const handleScrub = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setPlaybackState(prev => ({
        ...prev,
        currentTimestamp: Number(e.target.value),
        isPlaying: false,
      }));
    },
    [setPlaybackState],
  );

  const handleSkipBack = useCallback(() => {
    setPlaybackState(prev => ({
      ...prev,
      currentTimestamp: prev.minTimestamp,
      isPlaying: false,
    }));
  }, [setPlaybackState]);

  const handleSkipForward = useCallback(() => {
    setPlaybackState(prev => ({
      ...prev,
      currentTimestamp: prev.maxTimestamp,
      isPlaying: false,
    }));
  }, [setPlaybackState]);

  const handleSpeed = useCallback(
    (speed: number) => {
      setPlaybackState(prev => ({ ...prev, speedMultiplier: speed }));
    },
    [setPlaybackState],
  );

  const progress = pct(currentTimestamp, minTimestamp, maxTimestamp);
  const isAtEnd = currentTimestamp >= maxTimestamp;
  const noData = minTimestamp === maxTimestamp;

  return (
    <div
      className="absolute bottom-8 left-1/2 -translate-x-1/2 z-40"
      style={{ width: 'min(680px, calc(100vw - 3rem))' }}
    >
      {/* Glass panel */}
      <div className="bg-zinc-950/95 backdrop-blur-xl border border-zinc-700/80 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.6)] px-5 py-4">

        {/* ── Top row: clock label + speed selector ── */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Clock size={13} className="text-blue-400 shrink-0" />
            <span className="text-xs font-mono text-blue-300 tracking-wide">
              {noData ? 'No temporal data' : formatEpoch(currentTimestamp)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-zinc-500 uppercase tracking-widest mr-1">Speed</span>
            {SPEED_OPTIONS.map(s => (
              <button
                key={s}
                id={`timeline-speed-${s}`}
                onClick={() => handleSpeed(s)}
                className={`
                  px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all duration-150 cursor-pointer
                  ${
                    speedMultiplier === s
                      ? 'bg-blue-600/30 border border-blue-500/50 text-blue-300'
                      : 'bg-zinc-800/60 border border-zinc-700/40 text-zinc-400 hover:bg-zinc-700/60 hover:text-zinc-200'
                  }
                `}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>

        {/* ── Scrubber ── */}
        <div className="relative mb-3 select-none">
          {/* Static track */}
          <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-linear-to-rgit  from-blue-600 to-cyan-400 transition-[width] duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Native range – invisible but interactive */}
          <input
            id="timeline-scrubber"
            type="range"
            min={minTimestamp}
            max={maxTimestamp}
            step={1}
            value={currentTimestamp}
            onChange={handleScrub}
            disabled={noData}
            className="absolute inset-0 w-full opacity-0 cursor-pointer h-1.5"
            style={{ margin: 0 }}
          />

          {/* Custom thumb */}
          <div
            className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white shadow-[0_0_10px_rgba(59,130,246,0.8)] border-2 border-blue-400 transition-[left] duration-100 pointer-events-none"
            style={{ left: `calc(${progress}% - 8px)` }}
          />
        </div>

        {/* ── Bound labels ── */}
        <div className="flex justify-between text-[10px] text-zinc-600 font-mono mb-3 px-0.5">
          <span>{minTimestamp ? formatEpoch(minTimestamp) : '—'}</span>
          <span>{maxTimestamp ? formatEpoch(maxTimestamp) : '—'}</span>
        </div>

        {/* ── Transport controls ── */}
        <div className="flex items-center justify-center gap-3">
          <button
            id="timeline-skip-back"
            onClick={handleSkipBack}
            title="Jump to start"
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-all duration-150 cursor-pointer"
          >
            <SkipBack size={16} />
          </button>

          <button
            id="timeline-play-pause"
            onClick={togglePlay}
            disabled={noData}
            title={isPlaying ? 'Pause' : isAtEnd ? 'Replay' : 'Play'}
            className={`
              flex items-center justify-center w-10 h-10 rounded-xl border transition-all duration-200 cursor-pointer
              ${
                isPlaying
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300 shadow-[0_0_16px_rgba(59,130,246,0.3)]'
                  : 'bg-zinc-800/70 border-zinc-700/50 text-zinc-200 hover:bg-blue-600/15 hover:border-blue-500/40 hover:text-blue-300'
              }
              disabled:opacity-40 disabled:cursor-not-allowed
            `}
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} />}
          </button>

          <button
            id="timeline-skip-forward"
            onClick={handleSkipForward}
            title="Jump to end"
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-all duration-150 cursor-pointer"
          >
            <SkipForward size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
