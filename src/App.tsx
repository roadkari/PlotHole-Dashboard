import { useState, useEffect, useMemo, useRef, useCallback, type CSSProperties } from 'react';
import DeckGL from '@deck.gl/react';
import { Map as MapGL } from 'react-map-gl/maplibre';
import { H3HexagonLayer } from '@deck.gl/geo-layers';
import { TextLayer, ScatterplotLayer } from '@deck.gl/layers';
import { Layers, Info, Hexagon, Activity, Map as MapIcon, Navigation2, Loader, Clock, BarChart3, AlertTriangle, Search, LocateFixed } from 'lucide-react';
import { supabase } from './lib/supabase';
import { cellToLatLng, cellToParent, getResolution, cellToChildren } from 'h3-js';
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

// View definitions for the segmented control
const VIEW_OPTIONS = [
  { key: 'view_latest_road_state', label: 'Latest', desc: 'Raw assessment', icon: Clock },
  { key: 'view_average_road_state', label: 'Average', desc: 'Noise reduction', icon: BarChart3 },
  { key: 'view_worst_case_road_state', label: 'Worst Case', desc: 'Hazard priority', icon: AlertTriangle },
] as const;

type MapStyleKey = 'standard' | 'dark' | 'satellite';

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

// All tile providers here are 100% free — no API key required
const MAP_STYLES: Record<MapStyleKey, MapStyleDef> = {
  standard: {
    label: 'Standard',
    thumbnail: 'https://tile.openstreetmap.org/5/15/10.png',
    style: makeRasterStyle(
      ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      '\u00a9 OpenStreetMap contributors',
      19
    ),
  },
  dark: {
    label: 'Dark',
    thumbnail: 'https://tile.openstreetmap.org/5/15/10.png',
    style: {
      version: 8,
      sources: {
        'osm-tiles': {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '\u00a9 OpenStreetMap contributors',
        },
      },
      layers: [
        {
          id: 'osm-dark-layer',
          type: 'raster',
          source: 'osm-tiles',
          minzoom: 0,
          maxzoom: 19,
          paint: {
            'raster-brightness-max': 0.25,
            'raster-saturation': -0.8,
            'raster-contrast': 0.5,
          },
        },
      ],
    },
  },
  satellite: {
    label: 'Satellite',
    thumbnail: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/10/15',
    style: makeRasterStyle(
      ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      '\u00a9 Esri, Maxar, Earthstar Geographics',
      22
    ),
  },
};

// Helper function to map Deck.gl zoom levels to H3 Resolutions
const getH3ResForZoom = (zoom: number): number => {
  if (zoom > 18) return 14;
  if (zoom > 16) return 12;
  if (zoom > 14) return 10;
  if (zoom > 12) return 8;
  if (zoom > 10) return 6;
  return 4;
};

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

// Shared panel style
const PANEL = 'bg-zinc-950/95 backdrop-blur-xl border border-zinc-700/80 shadow-[0_8px_32px_rgba(0,0,0,0.6)]';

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
  const [activeSeverities, setActiveSeverities] = useState<number[]>([0, 1, 2, 3]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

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

  const aggregatedData = useMemo(() => {
    if (!rawData.length) return [];

    const targetRes = getH3ResForZoom(viewState.zoom);
    const rawRes = getResolution(rawData[0].h3_hexagon_id);

    if (targetRes >= rawRes) return rawData;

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
        existing.ri_class = Math.max(existing.ri_class, point.ri_class);
        existing.aggregated_count += 1;
        parentMap.set(parentHex, existing);
      }
    });

    return Array.from(parentMap.values());
  }, [rawData, viewState.zoom]);

  const filteredData = useMemo(() => {
    return aggregatedData.filter(d => activeSeverities.includes(d.ri_class));
  }, [aggregatedData, activeSeverities]);

  const hierarchicalData = useMemo(() => {
    if (!filteredData.length || !rawData.length) return [];
    
    const targetRes = getResolution(filteredData[0].h3_hexagon_id);
    const rawRes = getResolution(rawData[0].h3_hexagon_id);
    const childRes = Math.min(targetRes + 1, rawRes);
    
    if (targetRes === childRes) return filteredData.map(d => ({ ...d, isTarget: true }));

    const childMap = new Set<string>();
    rawData.forEach(point => {
      if (activeSeverities.includes(point.ri_class)) {
        try {
          const childHex = cellToParent(point.h3_hexagon_id, childRes);
          childMap.add(childHex);
        } catch (e) {
          childMap.add(point.h3_hexagon_id);
        }
      }
    });

    const result = [];
    for (const parent of filteredData) {
      try {
        const children = cellToChildren(parent.h3_hexagon_id, childRes);
        for (const childHex of children) {
          result.push({
            ...parent,
            h3_hexagon_id: childHex,
            isTarget: childMap.has(childHex),
            parent_id: parent.h3_hexagon_id
          });
        }
      } catch (err) {
        result.push({ ...parent, isTarget: true });
      }
    }
    return result;
  }, [filteredData, rawData, activeSeverities]);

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
    // Layer 1: The large parent hexagon (Flat 2D Zone)
    new H3HexagonLayer({
      id: 'h3-hexagon-layer-parent',
      data: filteredData,
      pickable: true,
      wireframe: false,
      stroked: true,
      filled: true,
      extruded: false,
      getHexagon: (d: any) => d.h3_hexagon_id,
      getFillColor: (d: any) => {
        let color: [number, number, number];
        switch (d.ri_class) {
          case 0: color = [34, 197, 94]; break;
          case 1: color = [234, 179, 8]; break;
          case 2: color = [249, 115, 22]; break;
          case 3: color = [239, 68, 68]; break;
          default: color = [100, 116, 139]; break;
        }
        return [color[0], color[1], color[2], 100] as [number, number, number, number];
      },
      getLineColor: [0, 0, 0, 150] as [number, number, number, number],
      lineWidthMinPixels: 2,
      parameters: { depthTest: false }, // Guarantee overlay on top of basemap without z-fighting
      onHover
    }),

    // Layer 2: The small empty child hexagons (Flat 2D Wireframes)
    new H3HexagonLayer({
      id: 'h3-hexagon-layer-children-empty',
      data: hierarchicalData.filter(d => !d.isTarget),
      pickable: true,
      wireframe: false,
      stroked: true,
      filled: true,
      extruded: false,
      getHexagon: (d: any) => d.h3_hexagon_id,
      getFillColor: [0, 0, 0, 0] as [number, number, number, number], // Fully transparent
      getLineColor: [0, 0, 0, 120] as [number, number, number, number],
      lineWidthMinPixels: 1,
      parameters: { depthTest: false }, // Guarantee overlay on top of parent zone
      onHover
    }),

    // Layer 3: The actual pothole targets (3D Towers)
    new H3HexagonLayer({
      id: 'h3-hexagon-layer-children-target',
      data: hierarchicalData.filter(d => d.isTarget),
      pickable: true,
      wireframe: true,
      filled: true,
      extruded: true,
      elevationScale: 1,
      getElevation: (d: any) => {
        let baseElev = 1;
        switch (d.ri_class) {
          case 0: baseElev = 1; break;
          case 1: baseElev = 4; break;
          case 2: baseElev = 10; break;
          case 3: baseElev = 20; break;
        }
        return baseElev * 2;
      },
      getHexagon: (d: any) => d.h3_hexagon_id,
      getFillColor: (d: any) => {
        let color: [number, number, number];
        switch (d.ri_class) {
          case 0: color = [34, 197, 94]; break;
          case 1: color = [234, 179, 8]; break;
          case 2: color = [249, 115, 22]; break;
          case 3: color = [239, 68, 68]; break;
          default: color = [100, 116, 139]; break;
        }
        return [Math.floor(color[0] * 0.4), Math.floor(color[1] * 0.4), Math.floor(color[2] * 0.4), 255] as [number, number, number, number];
      },
      getLineColor: [0, 0, 0, 200] as [number, number, number, number],
      lineWidthMinPixels: 1,
      onHover
    }),
    new TextLayer({
      id: 'h3-text-layer',
      data: filteredData,
      getPosition: (d: HexData) => {
        const [lat, lng] = cellToLatLng(d.h3_hexagon_id);
        return [lng, lat, 2]; // Place it at the base inside the hexagon
      },
      getText: (d: HexData) => d.ri_class.toString(),
      getSize: 24,
      getColor: [255, 255, 255, 255],
      getAngle: 0,
      getTextAnchor: 'middle',
      getAlignmentBaseline: 'center',
      billboard: true, // This ensures it stays upright to the user's viewport
      fontFamily: 'Inter, sans-serif',
      fontWeight: 'bold',
      parameters: { depthTest: false }, // Disables depth testing so it's always visible even inside the 3D hexagon
    }),
    ...(userLocation ? [
      new ScatterplotLayer({
        id: 'user-location-ring',
        data: [userLocation],
        getPosition: d => [d.lng, d.lat, 1],
        getFillColor: [59, 130, 246, 40],
        getRadius: 30,
        radiusUnits: 'pixels',
        pickable: false,
        parameters: { depthTest: false },
      }),
      new ScatterplotLayer({
        id: 'user-location-dot',
        data: [userLocation],
        getPosition: d => [d.lng, d.lat, 2],
        getFillColor: [59, 130, 246, 255],
        getLineColor: [255, 255, 255, 255],
        lineWidthMinPixels: 2,
        getRadius: 8,
        radiusUnits: 'pixels',
        pickable: false,
        parameters: { depthTest: false },
      })
    ] : [])
  ];

  const severityInfo = hoverInfo ? SEVERITY_CONFIG[hoverInfo.object.ri_class] ?? {
    label: 'Unknown', tag: 'N/A', color: 'rgb(100, 116, 139)',
    bgClass: 'bg-zinc-500/20', textClass: 'text-zinc-400', borderClass: 'border-zinc-500/30'
  } : null;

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
      )}

      {/* ═══════════════════════════════════════════════
           RIGHT EDGE — Compass + Layer Switcher
         ═══════════════════════════════════════════════ */}
      <div className="absolute right-6 bottom-8 z-40 flex flex-col items-end gap-3">

        {/* Find Me (Geolocation) */}
        <button
          onClick={() => {
            if ('geolocation' in navigator) {
              navigator.geolocation.getCurrentPosition((pos) => {
                setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                setViewState({
                  longitude: pos.coords.longitude,
                  latitude: pos.coords.latitude,
                  zoom: 17,
                  pitch: 45,
                  bearing: 0,
                  transitionDuration: 1500
                } as any);
              });
            }
          }}
          title="My Location"
          className={`
            group relative w-12 h-12 rounded-full
            bg-zinc-950/95 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)]
            border flex items-center justify-center cursor-pointer
            transition-all duration-300
            ${userLocation ? 'border-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.2)]' : 'border-zinc-700/80 hover:border-zinc-500'}
          `}
        >
          <LocateFixed size={20} className={userLocation ? 'text-blue-400' : 'text-zinc-400 group-hover:text-zinc-200'} />
        </button>

        {/* Jump to Data */}
        <button
          onClick={() => {
            if (filteredData.length > 0) {
              const [lat, lng] = cellToLatLng(filteredData[0].h3_hexagon_id);
              setViewState({
                longitude: lng,
                latitude: lat,
                zoom: 19,
                pitch: 45,
                bearing: 0,
                transitionDuration: 1000
              } as any);
            }
          }}
          title="Jump to Data"
          className={`
            group relative w-12 h-12 rounded-full
            bg-zinc-950/95 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)]
            border border-zinc-700/80 hover:border-zinc-500 flex items-center justify-center cursor-pointer
            transition-all duration-300
          `}
        >
          <Hexagon size={20} className="text-orange-400/80 group-hover:text-orange-300" />
        </button>

        {/* Compass */}
        <button
          onClick={resetNorth}
          title={bearing === 0 && pitch === 0 ? 'Facing North' : 'Reset to North'}
          className={`
            group relative w-14 h-14 rounded-full
            bg-zinc-950/95 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.6)]
            border flex items-center justify-center cursor-pointer
            transition-all duration-300
            ${bearing !== 0 || pitch !== 0
              ? 'border-blue-500/40 hover:border-blue-400/60'
              : 'border-zinc-700/80 hover:border-zinc-500'}
          `}
        >
          <div
            className="absolute inset-0 transition-transform duration-300 ease-out"
            style={{ transform: `rotate(${-bearing}deg)` } as CSSProperties}
          >
            <div className="absolute top-1t-1/2 -translate-x-1/2 w-0.5-[6px] rounded-full bg-red-400/80" />
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-0.5 h-1.25 rounded-full bg-zinc-600" />
            <div className="absolute right-1 top-1/2 -translate-y-1/2 h-0.5 w-1.25rounded-full bg-zinc-600" />
            <div className="absolute left-1 top-1/2 -translate-y-1/2 h-0.5 w-1.25 rounded-full bg-zinc-600" />
          </div>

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

        {/* Layer Switcher */}
        <div
          onMouseEnter={() => setLayerPickerOpen(true)}
          onMouseLeave={() => setLayerPickerOpen(false)}
        >
          {!layerPickerOpen && (
            <button
              className={`flex items-center gap-2 ${PANEL} rounded-xl px-4 py-3 hover:border-zinc-500! transition-colors cursor-pointer`}
              onClick={() => setLayerPickerOpen(true)}
            >
              <MapIcon size={18} className="text-zinc-300" />
              <span className="text-sm font-medium text-zinc-300">{MAP_STYLES[activeMapStyle].label}</span>
            </button>
          )}

          {layerPickerOpen && (
            <div className={`${PANEL} rounded-xl p-3`}>
              <div className="flex items-center gap-2 mb-3 px-1">
                <MapIcon size={14} className="text-zinc-400" />
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Map Type</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(MAP_STYLES) as MapStyleKey[]).map((key) => {
                  const s = MAP_STYLES[key];
                  const isActive = key === activeMapStyle;
                  return (
                    <button
                      key={key}
                      onClick={() => { setActiveMapStyle(key); setLayerPickerOpen(false); }}
                      className={`
                        group flex flex-col items-center gap-1.5 p-1.5 rounded-lg transition-all cursor-pointer
                        ${isActive ? 'bg-blue-600/20 ring-2 ring-blue-500' : 'hover:bg-zinc-800'}
                      `}
                    >
                      <div className={`
                        w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors
                        ${isActive ? 'border-blue-500' : 'border-zinc-700 group-hover:border-zinc-500'}
                      `}>
                        <img
                          src={s.thumbnail}
                          alt={s.label}
                          className={`w-full h-full object-cover ${key === 'dark' ? 'brightness-[0.35] saturate-50 contrast-125' : ''}`}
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

      {/* ═══════════════════════════════════════════════
           BOTTOM-LEFT — Scale Bar + Coords + Tile Status
         ═══════════════════════════════════════════════ */}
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

      {/* ═══════════════════════════════════════════════
           CONTROL PANEL — Redesigned
         ═══════════════════════════════════════════════ */}
      <div className={`absolute top-6 left-6 w-85 ${PANEL} rounded-2xl overflow-hidden`}>

        {/* ── Header ── */}
        <div className="px-5 pt-5 pb-4 border-b border-zinc-800/60">
          <div className="flex items-center gap-3">
            <div className="relative w-15 h-15 flex items-center justify-center">
              <img
                src="/PlotHole.svg"
                className="animate-[spin_8s_linear_infinite]"
              />
            </div>
            <div className="flex-1">
              <h1 className="text-3xl">PlotHole</h1>
              <p className="text-[11px] text-zinc-500 mt-0.5">Predictive Pavement Profilometry</p>
            </div>
            {/* Live hex count badge */}
            <div className="flex flex-col items-center justify-center relative w-11 h-11">
               <Hexagon size={38} className={`text-blue-500/60 fill-blue-500/10 ${loading ? 'animate-[spin_500ms_linear_infinite]' : ''}`} strokeWidth={1.5} />
               <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold text-blue-400 tabular-nums">
                 {loading ? '···' : filteredData.length}
               </span>
            </div>
          </div>

          {/* Search Bar */}
          <form 
            onSubmit={async (e) => {
              e.preventDefault();
              if (!searchQuery.trim()) return;
              setIsSearching(true);
              try {
                const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery)}&format=json&limit=1`);
                const data = await res.json();
                if (data && data.length > 0) {
                  setViewState({
                    ...viewState,
                    longitude: parseFloat(data[0].lon),
                    latitude: parseFloat(data[0].lat),
                    zoom: 16,
                    transitionDuration: 2000,
                  } as any);
                  setSearchQuery('');
                }
              } catch (err) {
                console.error('Geocoding error:', err);
              } finally {
                setIsSearching(false);
              }
            }}
            className="mt-4 relative flex items-center"
          >
            <Search size={14} className="absolute left-3 text-zinc-500" />
            <input 
              type="text"
              placeholder="Search location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-900/50 border border-zinc-700/50 rounded-lg py-2 pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/50 focus:bg-zinc-900 transition-all"
            />
            {isSearching && <Loader size={12} className="absolute right-3 text-blue-400 animate-spin" />}
          </form>
        </div>

        {/* ── View Switcher — Segmented Control ── */}
        <div className="px-4 py-3 border-b border-zinc-800/60">
          <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest mb-2 block">
            Aggregation View
          </span>
          <div className="grid grid-cols-3 gap-1.5 bg-zinc-900/60 rounded-xl p-1">
            {VIEW_OPTIONS.map((opt) => {
              const isActive = activeView === opt.key;
              const IconComp = opt.icon;
              return (
                <button
                  key={opt.key}
                  onClick={() => setActiveView(opt.key)}
                  className={`
                    relative flex flex-col items-center gap-1 py-2.5 px-1 rounded-lg
                    transition-all duration-200 cursor-pointer text-center
                    ${isActive
                      ? 'bg-blue-600/20 shadow-lg'
                      : 'hover:bg-zinc-800/80'}
                  `}
                >
                  {/* Active indicator bar */}
                  {isActive && (
                    <div className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-blue-500" />
                  )}
                  <IconComp
                    size={16}
                    className={`transition-colors ${isActive ? 'text-blue-400' : 'text-zinc-500'}`}
                  />
                  <span className={`text-[11px] font-semibold leading-tight ${isActive ? 'text-blue-300' : 'text-zinc-400'}`}>
                    {opt.label}
                  </span>
                  <span className={`text-[9px] leading-tight ${isActive ? 'text-blue-400/60' : 'text-zinc-600'}`}>
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Severity Legend — Compact Grid ── */}
        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 mb-2.5">
            <Info size={12} className="text-zinc-500" />
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">
              Severity Legend
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {SEVERITY_CONFIG.map((s, i) => {
              const isActive = activeSeverities.includes(i);
              return (
                <button 
                  key={i} 
                  onClick={() => {
                    setActiveSeverities(prev => 
                      prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i]
                    );
                  }}
                  className={`
                    flex items-center gap-2 p-1.5 rounded-lg border text-left cursor-pointer transition-all duration-200
                    ${isActive 
                      ? `bg-zinc-900/80 ${s.borderClass}` 
                      : 'bg-transparent border-transparent opacity-40 grayscale hover:opacity-80 hover:bg-zinc-900/40'}
                  `}
                >
                  <div
                    className={`w-3 h-3 rounded-sm shrink-0 shadow-[0_0_6px_rgba(0,0,0,0.3)] ${isActive ? 'scale-100' : 'scale-75'}`}
                    style={{ backgroundColor: s.color }}
                  />
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className={`text-[11px] font-semibold ${isActive ? 'text-zinc-200' : 'text-zinc-500'}`}>{i}</span>
                    <span className={`text-[11px] truncate ${isActive ? 'text-zinc-400' : 'text-zinc-600'}`}>{s.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}