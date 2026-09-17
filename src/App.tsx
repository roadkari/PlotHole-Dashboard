import { useState, useEffect, useMemo, useRef, useCallback, type CSSProperties } from 'react';
import DeckGL from '@deck.gl/react';
import { Map as MapGL } from 'react-map-gl/maplibre';
import { H3HexagonLayer } from '@deck.gl/geo-layers';
import { MapPin, Layers, Info, Hexagon, Activity, Map as MapIcon, Navigation2, Loader, Icon } from 'lucide-react';
import { supabase } from './lib/supabase';
import { cellToLatLng, cellToParent, getResolution } from 'h3-js';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapViewState } from '@deck.gl/core';

interface HexData {
  h3_hexagon_id: string;
  ri_class: number;
  aggregated_count?: number;
  [key: string]: unknown;
}

interface HoverInfo {
  object: HexData;
  x: number;
  y: number;
}

const SEVERITY_CONFIG = [
  { label: 'Smooth', tag: 'Optimal', color: 'rgb(34, 197, 94)', bgClass: 'bg-green-500/20', textClass: 'text-green-400', borderClass: 'border-green-500/30' },
  { label: 'Moderate', tag: 'Degrading', color: 'rgb(234, 179, 8)', bgClass: 'bg-yellow-500/20', textClass: 'text-yellow-400', borderClass: 'border-yellow-500/30' },
  { label: 'Rough', tag: 'Sealing Req.', color: 'rgb(249, 115, 22)', bgClass: 'bg-orange-500/20', textClass: 'text-orange-400', borderClass: 'border-orange-500/30' },
  { label: 'Severe', tag: 'Failing', color: 'rgb(239, 68, 68)', bgClass: 'bg-red-500/20', textClass: 'text-red-400', borderClass: 'border-red-500/30' },
];

type MapStyleKey = 'standard' | 'dark' | 'satellite' | 'terrain';

interface MapStyleDef {
  label: string;
  thumbnail: string;
  style: any;
}

const makeRasterStyle = (tiles: string[], attribution: string, maxzoom = 19): any => ({
  version: 8,
  sources: {
    'base-tiles': { type: 'raster', tiles, tileSize: 256, attribution }
  },
  layers: [
    { id: 'base-tiles-layer', type: 'raster', source: 'base-tiles', minzoom: 0, maxzoom }
  ]
});

const MAP_STYLES: Record<MapStyleKey, MapStyleDef> = {
  standard: {
    label: 'Standard',
    thumbnail: 'https://tile.openstreetmap.org/5/15/10.png',
    style: makeRasterStyle(
      ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      '\u00a9 OpenStreetMap contributors'
    ),
  },
  dark: {
    label: 'Dark',
    thumbnail: 'https://a.basemaps.cartocdn.com/dark_all/5/15/10.png',
    style: makeRasterStyle(
      [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
      ],
      '\u00a9 OpenStreetMap contributors \u00a9 CARTO'
    ),
  },
  satellite: {
    label: 'Satellite',
    thumbnail: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/10/15',
    style: makeRasterStyle(
      ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      '\u00a9 Esri, Maxar, Earthstar Geographics',
      18
    ),
  },
  terrain: {
    label: 'Terrain',
    thumbnail: 'https://tile.opentopomap.org/5/15/10.png',
    style: makeRasterStyle(
      ['https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://b.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://c.tile.opentopomap.org/{z}/{x}/{y}.png'],
      '\u00a9 OpenStreetMap contributors, SRTM | \u00a9 OpenTopoMap',
      17
    ),
  },
};

// Helper function to map Deck.gl zoom levels to H3 Resolutions
const getH3ResForZoom = (zoom: number): number => {
  if (zoom > 18) return 14; // ~1 meter
  if (zoom > 16) return 12; // ~9 meters
  if (zoom > 14) return 10; // ~66 meters
  if (zoom > 12) return 8;  // ~461 meters
  if (zoom > 10) return 6;  // ~3.2 kilometers
  return 4;                 // ~22 kilometers
};

/**
 * Compute the scale bar width and label for a given zoom + latitude.
 * Uses the Mercator meters-per-pixel formula at the given latitude.
 */
const computeScale = (zoom: number, latitude: number): { label: string; widthPx: number } => {
  const metersPerPx = (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / Math.pow(2, zoom);
  const niceDistances = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const targetMeters = metersPerPx * 120;

  let bestDist = niceDistances[0];
  for (const d of niceDistances) {
    if (d <= targetMeters * 1.5) bestDist = d;
  }

  const widthPx = Math.max(40, Math.min(200, Math.round(bestDist / metersPerPx)));
  const label = bestDist >= 1000 ? `${bestDist / 1000} km` : `${bestDist} m`;
  return { label, widthPx };
};

export default function App() {
  const [rawData, setRawData] = useState<any[]>([]);
  const [activeView, setActiveView] = useState('view_latest_road_state');
  const [loading, setLoading] = useState(true);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [activeMapStyle, setActiveMapStyle] = useState<MapStyleKey>('standard');
  const [layerPickerOpen, setLayerPickerOpen] = useState(false);
  const [tilesLoaded, setTilesLoaded] = useState(true);
  const hasInitialView = useRef(false);
  const mapRef = useRef<any>(null);

  const [viewState, setViewState] = useState<MapViewState>({
    longitude: 72.8777,
    latitude: 19.0760,
    zoom: 18,
    pitch: 45,
    bearing: 0
  });

  useEffect(() => {
    const fetchTelemetry = async () => {
      setLoading(true);
      try {
        const { data: telemetry, error } = await supabase
          .from(activeView)
          .select('*');

        if (error) {
          console.error('Error fetching data:', error);
        } else if (telemetry && telemetry.length > 0) {
          setRawData(telemetry);

          // Only fly to the data on the very first load
          if (!hasInitialView.current) {
            hasInitialView.current = true;
            const firstHex = telemetry[0].h3_hexagon_id;
            const [lat, lng] = cellToLatLng(firstHex);

            setViewState({
              longitude: lng,
              latitude: lat,
              zoom: 19,
              pitch: 45,
              bearing: 0
            });
          }
        }
      } catch (err) {
        console.error('Network error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchTelemetry();
  }, [activeView]);

  // dynamically aggregate the raw tiny hexes into larger parent hexes based on zoom
  const aggregatedData = useMemo(() => {
    if (!rawData.length) return [];

    const targetRes = getH3ResForZoom(viewState.zoom);
    const rawRes = getResolution(rawData[0].h3_hexagon_id);

    // If we are zoomed in enough, just show the raw data
    if (targetRes >= rawRes) return rawData;

    // Otherwise, group them into their parents
    const parentMap = new Map<string, any>();

    rawData.forEach(point => {
      const parentHex = cellToParent(point.h3_hexagon_id, targetRes);

      if (!parentMap.has(parentHex)) {
        parentMap.set(parentHex, {
          ...point,
          h3_hexagon_id: parentHex,
          aggregated_count: 1
        });
      } else {
        const existing = parentMap.get(parentHex);
        // "Worst-case scenario": The parent hex takes the color of its worst child
        existing.ri_class = Math.max(existing.ri_class, point.ri_class);
        existing.aggregated_count += 1;
        parentMap.set(parentHex, existing);
      }
    });

    return Array.from(parentMap.values());
  }, [rawData, viewState.zoom]);

  const onHover = useCallback((info: any) => {
    if (info.object) {
      setHoverInfo({
        object: info.object as HexData,
        x: info.x,
        y: info.y
      });
    } else {
      setHoverInfo(null);
    }
  }, []);

  const layers = [
    new H3HexagonLayer({
      id: 'h3-hexagon-layer',
      data: aggregatedData,
      pickable: true,
      wireframe: true,
      filled: true,
      extruded: true,
      getHexagon: (d: HexData) => d.h3_hexagon_id,
      getFillColor: (d: HexData) => {
        switch (d.ri_class) {
          case 0: return [34, 197, 94, 180];
          case 1: return [234, 179, 8, 180];
          case 2: return [249, 115, 22, 180];
          case 3: return [239, 68, 68, 180];
          default: return [100, 116, 139, 180];
        }
      },
      getLineColor: [0, 0, 0, 200],
      lineWidthMinPixels: 1,
      onHover
    })
  ];

  const severityInfo = hoverInfo ? SEVERITY_CONFIG[hoverInfo.object.ri_class] ?? {
    label: 'Unknown', tag: 'N/A', color: 'rgb(100, 116, 139)',
    bgClass: 'bg-zinc-500/20', textClass: 'text-zinc-400', borderClass: 'border-zinc-500/30'
  } : null;

  // Derived map info
  const bearing = viewState.bearing ?? 0;
  const pitch = viewState.pitch ?? 0;
  const scale = computeScale(viewState.zoom, viewState.latitude);

  const resetNorth = () => {
    setViewState(prev => ({ ...prev, bearing: 0, pitch: 0 }));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-zinc-900 font-sans text-white">
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState }) => setViewState(viewState as unknown as MapViewState)}
        controller={true}
        layers={layers}
      >
        <MapGL
          ref={mapRef}
          key={activeMapStyle}
          mapStyle={MAP_STYLES[activeMapStyle].style}
          style={{ width: '100vw', height: '100vh' }}
          onData={() => setTilesLoaded(false)}
          onIdle={() => setTilesLoaded(true)}
        />
      </DeckGL>

      {/* Floating Hex Metadata Tooltip */}
      {hoverInfo && severityInfo && (
        <div
          className="pointer-events-none absolute z-50"
          style={{
            left: hoverInfo.x + 16,
            top: hoverInfo.y - 12,
          }}
        >
          <div className={`
            min-w-[260px] rounded-xl border ${severityInfo.borderClass}
            bg-zinc-900/95 backdrop-blur-xl shadow-2xl
            overflow-hidden transition-all duration-150
          `}>
            {/* Severity color accent bar */}
            <div className="h-1" style={{ background: `linear-gradient(90deg, ${severityInfo.color}, transparent)` }} />

            <div className="p-3.5 space-y-3">
              {/* Hex ID */}
              <div className="flex items-center gap-2">
                <Hexagon size={14} className="text-zinc-500 shrink-0" />
                <span className="text-[11px] font-mono text-zinc-400 truncate">
                  {hoverInfo.object.h3_hexagon_id}
                </span>
              </div>

              {/* Severity Badge */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500 uppercase tracking-wider">Severity</span>
                <span className={`
                  inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold
                  ${severityInfo.bgClass} ${severityInfo.textClass} border ${severityInfo.borderClass}
                `}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: severityInfo.color }} />
                  Class {hoverInfo.object.ri_class}: {severityInfo.label}
                </span>
              </div>

              {/* Stats row */}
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
      )}

      {/* ═══════════════════════════════════════════════════════
           RIGHT EDGE — Compass + Layer Switcher (vertical stack)
         ═══════════════════════════════════════════════════════ */}
      <div className="absolute right-6 bottom-8 z-40 flex flex-col items-end gap-3">

        {/* ── Compass Rose ── */}
        <button
          onClick={resetNorth}
          title={bearing === 0 && pitch === 0 ? 'Facing North' : 'Reset to North'}
          className={`
            group relative w-14 h-14 rounded-full
            bg-zinc-900/90 backdrop-blur-md border shadow-2xl
            flex items-center justify-center cursor-pointer
            transition-all duration-300
            ${bearing !== 0 || pitch !== 0
              ? 'border-blue-500/40 hover:border-blue-400/60 hover:shadow-blue-500/10'
              : 'border-zinc-700 hover:border-zinc-500'}
          `}
        >
          {/* Cardinal tick marks — rotate with the map */}
          <div
            className="absolute inset-0 transition-transform duration-300 ease-out"
            style={{ transform: `rotate(${-bearing}deg)` } as CSSProperties}
          >
            <div className="absolute top-[4px] left-1/2 -translate-x-1/2 w-[2px] h-[6px] rounded-full bg-red-400/80" />
            <div className="absolute bottom-[4px] left-1/2 -translate-x-1/2 w-[2px] h-[5px] rounded-full bg-zinc-600" />
            <div className="absolute right-[4px] top-1/2 -translate-y-1/2 h-[2px] w-[5px] rounded-full bg-zinc-600" />
            <div className="absolute left-[4px] top-1/2 -translate-y-1/2 h-[2px] w-[5px] rounded-full bg-zinc-600" />
          </div>

          {/* Needle */}
          <Navigation2
            size={22}
            className="transition-transform duration-300 ease-out drop-shadow-md"
            style={{
              transform: `rotate(${-bearing}deg)`,
              color: bearing === 0 && pitch === 0 ? 'rgb(161,161,170)' : 'rgb(96,165,250)',
            }}
            fill={bearing === 0 && pitch === 0 ? 'rgb(63,63,70)' : 'rgba(59,130,246,0.35)'}
            strokeWidth={1.5}
          />

          {/* Floating "N" label */}
          <span
            className="absolute text-[9px] font-bold tracking-widest transition-all duration-300 ease-out pointer-events-none"
            style={{
              transform: `rotate(${-bearing}deg) translateY(-24px)`,
              color: bearing === 0 && pitch === 0 ? 'rgb(113,113,122)' : 'rgb(248,113,113)',
            } as CSSProperties}
          >
            N
          </span>
        </button>

        {/* ── Map Layer Switcher ── */}
        <div
          onMouseEnter={() => setLayerPickerOpen(true)}
          onMouseLeave={() => setLayerPickerOpen(false)}
        >
          {!layerPickerOpen && (
            <button
              className="flex items-center gap-2 bg-zinc-900/90 backdrop-blur-md border border-zinc-700 rounded-xl px-4 py-3 shadow-2xl hover:border-zinc-500 transition-colors cursor-pointer"
              onClick={() => setLayerPickerOpen(true)}
            >
              <MapIcon size={18} className="text-zinc-300" />
              <span className="text-sm font-medium text-zinc-300">{MAP_STYLES[activeMapStyle].label}</span>
            </button>
          )}

          {layerPickerOpen && (
            <div className="bg-zinc-900/95 backdrop-blur-xl border border-zinc-700 rounded-xl p-3 shadow-2xl">
              <div className="flex items-center gap-2 mb-3 px-1">
                <MapIcon size={14} className="text-zinc-400" />
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Map Type</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(MAP_STYLES) as MapStyleKey[]).map((key) => {
                  const s = MAP_STYLES[key];
                  const isActive = key === activeMapStyle;
                  return (
                    <button
                      key={key}
                      onClick={() => { setActiveMapStyle(key); setLayerPickerOpen(false); }}
                      className={`
                        group flex flex-col items-center gap-1.5 p-1.5 rounded-lg transition-all cursor-pointer
                        ${isActive
                          ? 'bg-blue-600/20 ring-2 ring-blue-500'
                          : 'hover:bg-zinc-800'
                        }
                      `}
                    >
                      <div className={`
                        w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors
                        ${isActive ? 'border-blue-500' : 'border-zinc-700 group-hover:border-zinc-500'}
                      `}>
                        <img
                          src={s.thumbnail}
                          alt={s.label}
                          className="w-full h-full object-cover"
                          draggable={false}
                        />
                      </div>
                      <span className={`text-[11px] font-medium ${isActive ? 'text-blue-400' : 'text-zinc-400'}`}>
                        {s.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════
           BOTTOM-LEFT — Scale Bar · Coordinates · Tile Status
         ═══════════════════════════════════════════════════════ */}
      <div className="absolute bottom-6 left-6 z-30 flex flex-col gap-2.5">
        {/* Scale Bar */}
        <div className="flex flex-col items-start">
          <span className="text-[10px] font-medium text-zinc-400 mb-1 tabular-nums">
            {scale.label}
          </span>
          <div className="relative" style={{ width: scale.widthPx }}>
            <div className="h-[3px] rounded-full w-full bg-gradient-to-r from-zinc-300 to-zinc-500" />
            <div className="absolute left-0 -top-[3px] w-[2px] h-[9px] bg-zinc-300 rounded-full" />
            <div className="absolute right-0 -top-[3px] w-[2px] h-[9px] bg-zinc-500 rounded-full" />
          </div>
        </div>

        {/* Coordinates + Bearing + Tile status */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-zinc-900/80 backdrop-blur-sm rounded-lg px-3 py-1.5 border border-zinc-800">
            <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
              {viewState.latitude.toFixed(5)}, {viewState.longitude.toFixed(5)}
            </span>
            <span className="text-zinc-700">|</span>
            <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
              Z{viewState.zoom.toFixed(1)}
            </span>
            {(bearing !== 0 || pitch !== 0) && (
              <>
                <span className="text-zinc-700">|</span>
                <span className="text-[10px] font-mono text-blue-400/80 tabular-nums">
                  {Math.round(bearing)}° bearing · {Math.round(pitch)}° tilt
                </span>
              </>
            )}
          </div>

          {/* Tile loading indicator */}
          <div className={`
            flex items-center gap-1.5 bg-zinc-900/80 backdrop-blur-sm rounded-lg px-2.5 py-1.5 border
            transition-all duration-500
            ${tilesLoaded ? 'border-zinc-800' : 'border-blue-500/30'}
          `}>
            {tilesLoaded ? (
              <>
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_4px_rgb(16,185,129)]" />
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

      {/* Control Panel */}
      <div className="absolute top-6 left-6 w-96 bg-zinc-900/90 backdrop-blur-md border border-zinc-700 rounded-xl p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-lg">
            <img src="/PlotHole.svg" width="30" height="30"/>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">PlotHole</h1>
            <p className="text-xs text-zinc-400">Predictive Pavement Profilometry</p>
          </div>
        </div>

        <div className="mb-6">
          <label className="flex items-center gap-2 text-sm font-medium text-zinc-300 mb-2">
            <Layers size={16} />
            Data Aggregation View
          </label>
          <select
            className="w-full bg-zinc-800 border border-zinc-700 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2.5"
            value={activeView}
            onChange={(e) => setActiveView(e.target.value)}
          >
            <option value="view_latest_road_state">Latest Assessment (Raw)</option>
            <option value="view_average_road_state">Historical Average (Noise Reduction)</option>
            <option value="view_worst_case_road_state">Worst-Case Severity (Hazard Priority)</option>
          </select>
        </div>

        <div className="flex items-center justify-between mb-6 text-sm">
          <span className="text-zinc-400">Active Datapoints:</span>
          {loading ? (
            <span className="text-blue-400 animate-pulse">Fetching...</span>
          ) : (
            <span className="font-mono bg-zinc-800 px-2 py-1 rounded border border-zinc-700">
              {aggregatedData.length} active hexes
            </span>
          )}
        </div>

        <div className="pt-4 border-t border-zinc-700">
          <div className="flex items-center gap-2 mb-3 text-sm text-zinc-300">
            <Info size={16} />
            <span>Severity Legend</span>
          </div>
          <div className="space-y-2 text-sm">
            {SEVERITY_CONFIG.map((s, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-4 h-4 rounded" style={{ backgroundColor: s.color }} />
                <span>Class {i}: {s.label} / {s.tag}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}