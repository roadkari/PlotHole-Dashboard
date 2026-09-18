import React from 'react';
import { Hexagon, Activity, Layers } from 'lucide-react';
import { getResolution } from 'h3-js';
import type { HoverInfo } from '../../types';
import { SEVERITY_CONFIG } from '../../constants';

interface HoverTooltipProps {
  hoverInfo: HoverInfo | null;
}

export const HoverTooltip: React.FC<HoverTooltipProps> = ({ hoverInfo }) => {
  if (!hoverInfo) return null;

  const severityInfo = SEVERITY_CONFIG[hoverInfo.object.ri_class] ?? {
    label: 'Unknown', tag: 'N/A', color: 'rgb(100, 116, 139)',
    bgClass: 'bg-zinc-500/20', textClass: 'text-zinc-400', borderClass: 'border-zinc-500/30'
  };

  return (
    <div
      className="pointer-events-none absolute z-50"
      style={{
        left: hoverInfo.x + 16,
        top: hoverInfo.y - 12,
      }}
    >
      <div className={`
        min-w-65 rounded-xl border ${severityInfo.borderClass}
        bg-zinc-950/95 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)]
        overflow-hidden transition-all duration-150
      `}>
        <div className="h-1" style={{ background: `linear-gradient(90deg, ${severityInfo.color}, transparent)` }} />

        <div className="p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <Hexagon size={14} className="text-zinc-500 shrink-0" />
            <span className="text-[11px] font-mono text-zinc-400 truncate">
              {hoverInfo.object.h3_hexagon_id}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-500 uppercase tracking-wider">Severity</span>
            {hoverInfo.object.isTarget === false ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-900/80 text-zinc-400 border border-zinc-700/50">
                Safe Sub-zone
              </span>
            ) : (
              <span className={`
                inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold
                ${severityInfo.bgClass} ${severityInfo.textClass} border ${severityInfo.borderClass}
              `}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: severityInfo.color }} />
                Class {hoverInfo.object.ri_class}: {severityInfo.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 pt-1 border-t border-zinc-800">
            <div className="flex items-center gap-1.5">
              <Activity size={12} className="text-zinc-500" />
              <span className="text-xs text-zinc-500">Points:</span>
              <span className="text-xs font-semibold text-zinc-200">
                {hoverInfo.object.aggregated_count || 1}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Layers size={12} className="text-zinc-500" />
              <span className="text-xs text-zinc-500">Res:</span>
              <span className="text-xs font-semibold text-zinc-200">
                {getResolution(hoverInfo.object.h3_hexagon_id)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
