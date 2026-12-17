import React, { useState } from 'react';
import { Hexagon, MapPin, Copy, Check, ExternalLink, X, Layers, Activity } from 'lucide-react';
import { cellToLatLng, getResolution } from 'h3-js';
import type { HexData } from '../../types';
import { SEVERITY_CONFIG, PANEL } from '../../constants';
import { formatCoordinates } from '../../utils/mapUtils';

interface SelectedHexCardProps {
  hex: HexData | null;
  onClose: () => void;
}

export const SelectedHexCard: React.FC<SelectedHexCardProps> = ({ hex, onClose }) => {
  const [copiedField, setCopiedField] = useState<'coords' | 'hex' | null>(null);

  if (!hex) return null;

  const [lat, lng] = cellToLatLng(hex.h3_hexagon_id);
  const coords = formatCoordinates(lat, lng);
  const res = getResolution(hex.h3_hexagon_id);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;

  const severityInfo = SEVERITY_CONFIG[hex.ri_class] ?? {
    label: 'Unknown',
    tag: 'N/A',
    color: 'rgb(100, 116, 139)',
    bgClass: 'bg-zinc-500/20',
    textClass: 'text-zinc-400',
    borderClass: 'border-zinc-500/30',
  };

  const handleCopy = async (value: string, field: 'coords' | 'hex') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable in insecure context
    }
  };

  return (
    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-40 w-85 max-w-[calc(100vw-2rem)]">
      <div className={`${PANEL} rounded-2xl overflow-hidden border ${severityInfo.borderClass}`}>
        <div
          className="h-1"
          style={{ background: `linear-gradient(90deg, ${severityInfo.color}, transparent)` }}
        />

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`
                inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold
                ${severityInfo.bgClass} ${severityInfo.textClass} border ${severityInfo.borderClass}
              `}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: severityInfo.color }} />
              Class {hex.ri_class}: {severityInfo.label}
            </span>

            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                <Layers size={12} className="text-zinc-500" />
                Res {res}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                <Activity size={12} className="text-zinc-500" />
                {hex.total_samples ?? hex.aggregated_count ?? 1}
              </span>
              <button
                onClick={onClose}
                title="Close"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Coordinates Row */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/90 border border-zinc-800 px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin size={14} className="text-blue-400 shrink-0" />
              <span className="text-xs font-mono text-zinc-200 truncate">{coords}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => handleCopy(coords, 'coords')}
                title="Copy coordinates"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors cursor-pointer"
              >
                {copiedField === 'coords' ? (
                  <>
                    <Check size={12} className="text-green-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={12} />
                    Copy
                  </>
                )}
              </button>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in Google Maps"
                className="p-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
              >
                <ExternalLink size={12} />
              </a>
            </div>
          </div>

          {/* H3 ID Row */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-3 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <Hexagon size={13} className="text-zinc-500 shrink-0" />
              <span className="text-[11px] font-mono text-zinc-400 truncate">
                {hex.h3_hexagon_id}
              </span>
            </div>
            <button
              onClick={() => handleCopy(hex.h3_hexagon_id, 'hex')}
              title="Copy H3 ID"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              {copiedField === 'hex' ? (
                <Check size={12} className="text-green-400" />
              ) : (
                <Copy size={12} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};