import React from 'react';
import { Loader } from 'lucide-react';
import { PANEL } from '../../constants';

interface BottomLeftControlsProps {
  scale: { label: string; widthPx: number };
  viewState: { latitude: number; longitude: number; zoom: number; bearing?: number; pitch?: number };
  tilesLoaded: boolean;
}

export const BottomLeftControls: React.FC<BottomLeftControlsProps> = ({ scale, viewState, tilesLoaded }) => {
  const bearing = viewState.bearing ?? 0;
  const pitch = viewState.pitch ?? 0;

  return (
    <div className="absolute bottom-6 left-6 z-30 flex flex-col gap-2.5">
      <div className="flex flex-col items-start">
        <span className="text-[10px] font-semibold text-white/90 mb-1 tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
          {scale.label}
        </span>
        <div className="relative" style={{ width: scale.widthPx }}>
          <div className="h-0.75rounded-full w-full bg-linear-to-rrom-white/90 to-white/50 shadow-[0_1px_3px_rgba(0,0,0,0.6)]" />
          <div className="absolute left-0 -top-0.75 w-0.5 h-2.25 bg-white/90 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.5)]" />
          <div className="absolute right-0 -top-0.75 w-0.5 h-2.25 bg-white/60 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.5)]" />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className={`flex items-center gap-2 ${PANEL} border-zinc-800/80! rounded-lg px-3 py-1.5`}>
          <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
            {viewState.latitude.toFixed(5)}, {viewState.longitude.toFixed(5)}
          </span>
          <span className="text-zinc-700">|</span>
          <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
            Z{viewState.zoom.toFixed(1)}
          </span>
          {(bearing !== 0 || pitch !== 0) && (
            <>
              <span className="text-zinc-700">|</span>
              <span className="text-[10px] font-mono text-blue-400/80 tabular-nums">
                {Math.round(bearing)}&deg; bearing &middot; {Math.round(pitch)}&deg; tilt
              </span>
            </>
          )}
        </div>

        <div className={`
          flex items-center gap-1.5 ${PANEL} border-zinc-800/80! rounded-lg px-2.5 py-1.5
          transition-all duration-500
          ${!tilesLoaded ? 'border-blue-500/30!' : ''}
        `}>
          {tilesLoaded ? (
            <>
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgb(16,185,129)]" />
              <span className="text-[10px] text-zinc-500">Ready</span>
            </>
          ) : (
            <>
              <Loader size={10} className="text-blue-400 animate-spin" />
              <span className="text-[10px] text-blue-400">Loading tiles&hellip;</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
