import React from 'react';
import type { MapViewState } from '@deck.gl/core';
import { PANEL } from '../../constants';

interface BottomLeftControlsProps {
  scale: { label: string; widthPx: number };
  viewState: MapViewState;
  tilesLoaded: boolean;
}

export const BottomLeftControls: React.FC<BottomLeftControlsProps> = ({
  scale,
  viewState,
  tilesLoaded,
}) => {
  const bearing = Math.round(viewState.bearing ?? 0);
  const pitch = Math.round(viewState.pitch ?? 0);

  return (
    <div className="pointer-events-none absolute left-4 bottom-6 z-40 flex flex-col items-start gap-2 select-none">
      {/* Dynamic Distance Scale Bar */}
      <div className="flex flex-col items-start gap-1 px-1">
        <span className="text-[10px] font-mono font-semibold text-zinc-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {scale.label}
        </span>
        <div
          className="h-1.5 border-x-2 border-b-2 border-zinc-200/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          style={{ width: `${scale.widthPx}px` }}
        />
      </div>

      {/* Compact Fixed-Width Telemetry Bar + Inline Status Dot */}
      <div
        className={`pointer-events-auto h-9 ${PANEL} rounded-xl px-3 flex items-center gap-2.5 text-[11px] font-mono text-zinc-300`}
      >
        <span className="tabular-nums">
          {viewState.latitude.toFixed(5)}, {viewState.longitude.toFixed(5)}
        </span>

        <span className="text-zinc-700">|</span>

        <span className="tabular-nums text-zinc-200">
          Z{viewState.zoom.toFixed(1)}
        </span>

        <span className="text-zinc-700">|</span>

        <span className="tabular-nums text-blue-400">
          {bearing}° · {pitch}°
        </span>

        <span className="text-zinc-700">|</span>

        <span
          className="relative flex h-2 w-2 shrink-0"
          title={tilesLoaded ? 'Map tiles ready' : 'Loading map tiles...'}
          aria-label={tilesLoaded ? 'Map tiles ready' : 'Loading map tiles'}
        >
          {!tilesLoaded && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 transition-colors duration-300 ${
              tilesLoaded ? 'bg-emerald-400' : 'bg-blue-400'
            }`}
          />
        </span>
      </div>
    </div>
  );
};