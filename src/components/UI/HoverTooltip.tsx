import React from 'react';
import { Hexagon, Activity, Layers, MapPin } from 'lucide-react';
import { cellToLatLng, getResolution } from 'h3-js';
import { LineChart, Line, YAxis, ResponsiveContainer } from 'recharts';
import type { HoverInfo } from '../../types';
import { SEVERITY_CONFIG } from '../../constants';
import { formatCoordinates } from '../../utils/mapUtils';

interface HoverTooltipProps {
  hoverInfo: HoverInfo | null;
}

const TOOLTIP_WIDTH = 280;
const TOOLTIP_HEIGHT = 210;

export const HoverTooltip: React.FC<HoverTooltipProps> = ({ hoverInfo }) => {
  if (!hoverInfo) return null;

  const { object, x, y } = hoverInfo;
  const res = getResolution(object.h3_hexagon_id);
  const [lat, lng] = cellToLatLng(object.h3_hexagon_id);
  const coords = formatCoordinates(lat, lng);

  const severityInfo = SEVERITY_CONFIG[object.ri_class] ?? {
    label: 'Unknown',
    tag: 'N/A',
    color: 'rgb(100, 116, 139)',
    bgClass: 'bg-zinc-500/20',
    textClass: 'text-zinc-400',
    borderClass: 'border-zinc-500/30',
  };

  const left =
    typeof window !== 'undefined' && x + 16 + TOOLTIP_WIDTH > window.innerWidth
      ? Math.max(12, x - TOOLTIP_WIDTH - 16)
      : x + 16;

  const top =
    typeof window !== 'undefined' && y - 12 + TOOLTIP_HEIGHT > window.innerHeight
      ? Math.max(12, window.innerHeight - TOOLTIP_HEIGHT - 12)
      : Math.max(12, y - 12);

  return (
    <div className="pointer-events-none absolute z-50" style={{ left, top }}>
      <div
        className={`
          min-w-68 rounded-xl border ${severityInfo.borderClass}
          bg-zinc-950/95 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)]
          overflow-hidden transition-all duration-150
        `}
      >
        <div
          className="h-1"
          style={{ background: `linear-gradient(90deg, ${severityInfo.color}, transparent)` }}
        />

        <div className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Hexagon size={14} className="text-zinc-500 shrink-0" />
            <span className="text-[11px] font-mono text-zinc-400 truncate">
              {object.h3_hexagon_id}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-300">
            <MapPin size={12} className="text-blue-400 shrink-0" />
            <span>{coords}</span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-500 uppercase tracking-wider">Severity</span>
            {object.isTarget === false ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-900/80 text-zinc-400 border border-zinc-700/50">
                Safe Sub-zone
              </span>
            ) : (
              <span
                className={`
                  inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold
                  ${severityInfo.bgClass} ${severityInfo.textClass} border ${severityInfo.borderClass}
                `}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: severityInfo.color }} />
                Class {object.ri_class}: {severityInfo.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 pt-1 border-t border-zinc-800">
            <div className="flex items-center gap-1.5">
              <Activity size={12} className="text-zinc-500" />
              <span className="text-xs text-zinc-500">Points:</span>
              <span className="text-xs font-semibold text-zinc-200">
                {object.aggregated_count || 1}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Layers size={12} className="text-zinc-500" />
              <span className="text-xs text-zinc-500">Res:</span>
              <span className="text-xs font-semibold text-zinc-200">{res}</span>
            </div>
          </div>

          {object.raw_sensor_snapshot?.z && (
            <div className="pt-2 border-t border-zinc-800 mt-2">
              <div className="flex justify-between items-center mb-1">
                <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">
                  Z-Axis Kinematics (50-Sample Window)
                </span>
              </div>
              <div className="h-16 w-full -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={object.raw_sensor_snapshot.z.map((val, i) => ({ index: i, z: val }))}
                  >
                    <YAxis domain={['auto', 'auto']} hide />
                    <Line
                      type="monotone"
                      dataKey="z"
                      stroke={severityInfo.color}
                      strokeWidth={1.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-between mt-1 px-1">
                <span className="text-[9px] text-zinc-500 font-mono">
                  μ: {object.z_mean?.toFixed(3)}
                </span>
                <span className="text-[9px] text-zinc-500 font-mono">
                  σ²: {object.z_variance?.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          <div className="pt-1.5 border-t border-zinc-800/80 text-[10px] text-zinc-500 flex items-center justify-between">
            <span>{res < 14 ? 'Click to step zoom' : 'Click to pin & copy'}</span>
            <span>Press C to copy</span>
          </div>
        </div>
      </div>
    </div>
  );
};