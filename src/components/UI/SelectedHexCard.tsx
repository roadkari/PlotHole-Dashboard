import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Hexagon,
  MapPin,
  Copy,
  Check,
  ExternalLink,
  X,
  Layers,
  Activity,
  ChevronDown,
  ChevronUp,
  Gauge,
  Cpu,
  Clock,
  Loader,
  AlertCircle,
  GripHorizontal,
} from 'lucide-react';
import { cellToLatLng, getResolution } from 'h3-js';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  YAxis,
  ReferenceLine,
  Tooltip,
} from 'recharts';
import type { HexData } from '../../types';
import { SEVERITY_CONFIG, PANEL } from '../../constants';
import { formatCoordinates } from '../../utils/mapUtils';
import { useHexTelemetry } from '../../hooks/useHexTelemetry';
import {
  computeProfilometryMetrics,
  formatEventTimestamp,
} from '../../utils/profilometryMath';
import { PavementProfileSVG } from './PavementProfileSVG';

interface SelectedHexCardProps {
  hex: HexData;
  activeView: string;
  onClose: () => void;
  onInteract?: () => void;
}

type AxisKey = 'z' | 'x' | 'y';

const VIEWPORT_MARGIN = 16;

interface DragSession {
  startClientX: number;
  startClientY: number;
  startOffsetX: number;
  startOffsetY: number;
  baseLeft: number;
  baseTop: number;
  width: number;
  height: number;
}

const clampValue = (val: number, min: number, max: number) =>
  min > max ? 0 : Math.min(max, Math.max(min, val));

export const SelectedHexCard: React.FC<SelectedHexCardProps> = ({
  hex,
  activeView,
  onClose,
  onInteract,
}) => {
  const [copiedField, setCopiedField] = useState<'coords' | 'hex' | null>(null);
  const [expandedHexId, setExpandedHexId] = useState<string | null>(null);
  const [activeAxis, setActiveAxis] = useState<AxisKey>('z');
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const asideRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragSession | null>(null);

  const hexId = hex.h3_hexagon_id;
  const res = getResolution(hexId);
  const isRes14 = res === 14;

  const { detail, loading, error } = useHexTelemetry(hexId, activeView);

  const metrics = useMemo(() => {
    if (!detail?.raw_sensor_snapshot?.z) return null;
    return computeProfilometryMetrics(detail.raw_sensor_snapshot.z, detail.speed_kmh);
  }, [detail]);

  const chartData = useMemo(() => {
    const snap = detail?.raw_sensor_snapshot;
    if (!snap) return [];
    const series = snap[activeAxis] ?? snap.z;
    return series.map((val, idx) => ({
      idx,
      ms: idx * 10,
      val,
    }));
  }, [detail, activeAxis]);

  const clampIntoViewport = useCallback(() => {
    const el = asideRef.current;
    if (!el) return;

    setOffset((prev) => {
      const rect = el.getBoundingClientRect();
      const baseLeft = rect.left - prev.x;
      const baseTop = rect.top - prev.y;

      const minX = VIEWPORT_MARGIN - baseLeft;
      const maxX = window.innerWidth - rect.width - VIEWPORT_MARGIN - baseLeft;
      const minY = VIEWPORT_MARGIN - baseTop;
      const maxY = window.innerHeight - rect.height - VIEWPORT_MARGIN - baseTop;

      const nextX = clampValue(prev.x, minX, maxX);
      const nextY = clampValue(prev.y, minY, maxY);

      return nextX === prev.x && nextY === prev.y ? prev : { x: nextX, y: nextY };
    });
  }, []);

  useEffect(() => {
    window.addEventListener('resize', clampIntoViewport);
    return () => window.removeEventListener('resize', clampIntoViewport);
  }, [clampIntoViewport]);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a')) return;

    const el = asideRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    dragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
      baseLeft: rect.left - offset.x,
      baseTop: rect.top - offset.y,
      width: rect.width,
      height: rect.height,
    };

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    onInteract?.();
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session) return;

    const rawX = session.startOffsetX + (e.clientX - session.startClientX);
    const rawY = session.startOffsetY + (e.clientY - session.startClientY);

    const minX = VIEWPORT_MARGIN - session.baseLeft;
    const maxX = window.innerWidth - session.width - VIEWPORT_MARGIN - session.baseLeft;
    const minY = VIEWPORT_MARGIN - session.baseTop;
    const maxY = window.innerHeight - session.height - VIEWPORT_MARGIN - session.baseTop;

    setOffset({
      x: clampValue(rawX, minX, maxX),
      y: clampValue(rawY, minY, maxY),
    });
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const [lat, lng] = cellToLatLng(hexId);
  const coords = formatCoordinates(lat, lng);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
  const isExpanded = expandedHexId === hexId;

  const displayClass = hex.ri_class;
  const severityInfo = SEVERITY_CONFIG[displayClass] ?? {
    label: 'Unknown',
    tag: 'N/A',
    riRange: 'N/A',
    summary: '',
    color: 'rgb(100, 116, 139)',
    bgClass: 'bg-zinc-500/20',
    textClass: 'text-zinc-400',
    borderClass: 'border-zinc-500/30',
  };

  const sampleCount =
    detail?.total_samples ?? hex.total_samples ?? hex.aggregated_count ?? 1;

  const handleCopy = async (value: string, field: 'coords' | 'hex') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable in insecure context
    }
  };

  const toggleExpanded = () => {
    setExpandedHexId((prev) => (prev === hexId ? null : hexId));
    requestAnimationFrame(clampIntoViewport);
  };

  return (
    <aside
      ref={asideRef}
      onMouseEnter={onInteract}
      className="absolute top-4 right-4 z-40 w-[352px] max-w-[calc(100vw-2rem)]"
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        willChange: isDragging ? 'transform' : 'auto',
      }}
    >
      <div
        className={`${PANEL} rounded-2xl overflow-hidden border ${severityInfo.borderClass} flex flex-col max-h-[calc(100vh-17.5rem)]`}
      >
        {/* Top Severity Accent Strip */}
        <div
          className="h-1 shrink-0"
          style={{
            background: `linear-gradient(90deg, ${severityInfo.color}, transparent)`,
          }}
        />

        {/* Isolated Drag Handle Header */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onDoubleClick={() => setOffset({ x: 0, y: 0 })}
          title="Drag to move · Double-click to re-dock"
          className={`
            px-3 py-2.5 border-b border-zinc-800/70 flex items-center justify-between gap-2
            select-none shrink-0 touch-none
            ${isDragging ? 'cursor-grabbing bg-zinc-900/80' : 'cursor-grab hover:bg-zinc-900/40'}
          `}
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal size={14} className="text-zinc-600 shrink-0" />
            <span
              className={`
                inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold truncate
                ${severityInfo.bgClass} ${severityInfo.textClass} border ${severityInfo.borderClass}
              `}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: severityInfo.color }}
              />
              Class {displayClass}: {severityInfo.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400"
              title="H3 Spatial Resolution"
            >
              <Layers size={12} className="text-zinc-500" />
              R{res}
            </span>
            <span
              className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400"
              title={isRes14 ? 'Total sensor windows in this cell' : 'Aggregated child hexagons'}
            >
              <Activity size={12} className="text-zinc-500" />
              {sampleCount}
            </span>
            <button
              type="button"
              onClick={onClose}
              title="Close Inspector"
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Scrollable Body (Dark Hairline Scrollbar) */}
        <div className="p-3 space-y-2.5 overflow-y-auto dark-scrollbar">
          {/* Dynamic 2D Pavement Profilometry Visual (Res 14 only) */}
          {isRes14 ? (
            loading ? (
              <div className="h-[118px] rounded-xl bg-zinc-900/70 border border-zinc-800 flex items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader size={14} className="animate-spin text-blue-400" />
                Loading 100 Hz profilometry trace...
              </div>
            ) : error ? (
              <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-3 py-2 flex items-center gap-2 text-xs text-amber-400">
                <AlertCircle size={14} className="shrink-0" />
                <span>{error}</span>
              </div>
            ) : (
              <PavementProfileSVG
                riClass={displayClass}
                severityColor={severityInfo.color}
                zSamples={detail?.raw_sensor_snapshot?.z ?? null}
                metrics={metrics}
              />
            )
          ) : (
            <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 px-3 py-2 text-[11px] text-zinc-400">
              Zoom down to <span className="font-mono text-zinc-200">Res 14</span> to inspect the 100 Hz pavement cross-section &amp; ONNX telemetry.
            </div>
          )}

          {/* Coordinates + Copy + Google Maps Row */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/90 border border-zinc-800 px-2.5 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin size={13} className="text-blue-400 shrink-0" />
              <span className="text-[11px] font-mono text-zinc-200 truncate">
                {coords}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy(coords, 'coords')}
                title="Copy coordinates"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors cursor-pointer"
              >
                {copiedField === 'coords' ? (
                  <>
                    <Check size={11} className="text-green-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={11} />
                    Copy
                  </>
                )}
              </button>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in Google Maps"
                className="p-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors"
              >
                <ExternalLink size={11} />
              </a>
            </div>
          </div>

          {/* H3 ID Row */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-2.5 py-1">
            <div className="flex items-center gap-2 min-w-0">
              <Hexagon size={12} className="text-zinc-500 shrink-0" />
              <span className="text-[11px] font-mono text-zinc-400 truncate">
                {hexId}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(hexId, 'hex')}
              title="Copy H3 ID"
              className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              {copiedField === 'hex' ? (
                <Check size={12} className="text-green-400" />
              ) : (
                <Copy size={12} />
              )}
            </button>
          </div>

          {/* Foldable "Signal & ONNX Telemetry" Accordion */}
          {isRes14 && !loading && detail && (
            <div className="border-t border-zinc-800/80 pt-2">
              <button
                type="button"
                onClick={toggleExpanded}
                aria-expanded={isExpanded}
                className="w-full flex items-center justify-between px-2 py-1 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800/70 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Cpu size={13} className="text-blue-400" />
                  Signal &amp; ONNX Math
                </span>
                {isExpanded ? (
                  <ChevronUp size={14} className="text-zinc-400" />
                ) : (
                  <ChevronDown size={14} className="text-zinc-400" />
                )}
              </button>

              {isExpanded && (
                <div className="mt-2 space-y-2.5">
                  {/* 50-Sample Recharts Waveform with Axis Toggle */}
                  {chartData.length > 0 ? (
                    <div className="rounded-xl bg-zinc-900/80 border border-zinc-800 p-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Linear Accel (m/s²)
                        </span>
                        <div className="flex items-center gap-0.5 bg-zinc-950 rounded-md p-0.5 border border-zinc-800">
                          {(['z', 'x', 'y'] as AxisKey[]).map((axis) => (
                            <button
                              key={axis}
                              type="button"
                              onClick={() => setActiveAxis(axis)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase cursor-pointer transition-colors ${
                                activeAxis === axis
                                  ? 'bg-blue-500/20 text-blue-300'
                                  : 'text-zinc-500 hover:text-zinc-300'
                              }`}
                            >
                              {axis}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="h-20 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={chartData} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                            <YAxis domain={['auto', 'auto']} hide />
                            <ReferenceLine y={0} stroke="#3f3f46" strokeDasharray="2 2" />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: 'rgba(9, 9, 11, 0.95)',
                                border: '1px solid rgba(63, 63, 70, 0.8)',
                                borderRadius: '8px',
                                fontSize: '10px',
                                fontFamily: 'monospace',
                                padding: '4px 8px',
                              }}
                              labelFormatter={(label) => `${Number(label) * 10} ms`}
                              formatter={(value) => [
                                typeof value === 'number' ? `${value.toFixed(2)} m/s²` : String(value ?? ''),
                                `${activeAxis.toUpperCase()}-axis`,
                              ]}
                            />
                            <Area
                              type="monotone"
                              dataKey="val"
                              stroke={severityInfo.color}
                              fill={severityInfo.color}
                              fillOpacity={0.15}
                              strokeWidth={1.6}
                              dot={false}
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-zinc-900/60 border border-zinc-800 px-3 py-2 text-[11px] text-zinc-500">
                      Legacy record — raw 50-sample waveform was not captured on this build.
                    </div>
                  )}

                  {/* ONNX [1, 3] Velocity-Normalized Input Vector */}
                  {metrics && (
                    <div>
                      <div className="flex items-center justify-between mb-1 px-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          ONNX Input Vector (50 km/h Ref)
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500">
                          ×{metrics.normScalar.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div className="rounded-lg bg-zinc-900/80 border border-zinc-800 px-2 py-1.5">
                          <div className="text-[9px] uppercase text-zinc-500">norm_rms</div>
                          <div className="font-mono text-xs font-semibold text-zinc-100 mt-0.5">
                            {metrics.normRms.toFixed(2)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-zinc-900/80 border border-zinc-800 px-2 py-1.5">
                          <div className="text-[9px] uppercase text-zinc-500">norm_var</div>
                          <div className="font-mono text-xs font-semibold text-zinc-100 mt-0.5">
                            {metrics.normVariance.toFixed(2)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-zinc-900/80 border border-zinc-800 px-2 py-1.5">
                          <div className="text-[9px] uppercase text-zinc-500">entropy</div>
                          <div className="font-mono text-xs font-semibold text-zinc-100 mt-0.5">
                            {metrics.entropy.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Acquisition & Kinematics Metadata */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-2 py-1 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-zinc-500">
                        <Gauge size={11} />
                        Speed
                      </span>
                      <span className="font-mono text-zinc-200">
                        {detail.speed_kmh.toFixed(1)} km/h
                      </span>
                    </div>

                    <div className="rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-2 py-1 flex items-center justify-between">
                      <span className="text-zinc-500">GPS Acc</span>
                      <span className="font-mono text-zinc-200">
                        {detail.gps_accuracy_m != null
                          ? `±${detail.gps_accuracy_m.toFixed(1)} m`
                          : 'Legacy'}
                      </span>
                    </div>

                    <div className="rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-2 py-1 flex items-center justify-between">
                      <span className="text-zinc-500">Raw μ / σ²</span>
                      <span className="font-mono text-zinc-200">
                        {detail.z_mean != null && detail.z_variance != null
                          ? `${detail.z_mean.toFixed(2)} / ${detail.z_variance.toFixed(2)}`
                          : 'N/A'}
                      </span>
                    </div>

                    <div className="rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-2 py-1 flex items-center justify-between">
                      <span className="text-zinc-500">Span</span>
                      <span className="font-mono text-zinc-200">
                        {metrics ? `${metrics.windowSpanMeters.toFixed(1)} m` : '0.5 s'}
                      </span>
                    </div>
                  </div>

                  {/* Footer: Device + Timestamp */}
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 px-0.5 pt-1 border-t border-zinc-800/70">
                    <span className="truncate max-w-[175px]" title={detail.device_alias ?? undefined}>
                      {detail.device_alias ?? 'Unknown device'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono shrink-0">
                      <Clock size={10} />
                      {formatEventTimestamp(detail.timestamp)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};