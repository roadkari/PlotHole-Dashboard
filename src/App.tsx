import { useState, useEffect, useMemo } from 'react';
import DeckGL from '@deck.gl/react';
import { Map as MapGL } from 'react-map-gl/maplibre';
import { H3HexagonLayer } from '@deck.gl/geo-layers';
import { MapPin, Layers, Info } from 'lucide-react';
import { supabase } from './lib/supabase';
import { cellToLatLng, cellToParent, getResolution } from 'h3-js'; // Added cellToParent & getResolution
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapViewState } from '@deck.gl/core';

interface HexData {
  h3_hexagon_id: string;
  ri_class: number;
  aggregated_count?: number;
  [key: string]: unknown;
}

// Using a universally reliable OpenStreetMap Raster tile to fix your blank white background
const MAP_STYLE: any = {
  version: 8,
  sources: {
    'osm-tiles': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors'
    }
  },
  layers: [
    {
      id: 'osm-tiles-layer',
      type: 'raster',
      source: 'osm-tiles',
      minzoom: 0,
      maxzoom: 19
    }
  ]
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

export default function App() {
  const [rawData, setRawData] = useState<any[]>([]);
  const [activeView, setActiveView] = useState('view_latest_road_state');
  const [loading, setLoading] = useState(true);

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

  const layers = [
    new H3HexagonLayer({
      id: 'h3-hexagon-layer',
      data: aggregatedData,
      pickable: true,
      wireframe: true, // Set to true so you can see the borders of the scaled hexes
      filled: true,
      extruded: false,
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
      getLineColor: [0, 0, 0, 200], // Dark borders for visibility
      lineWidthMinPixels: 1
    })
  ];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-zinc-900 font-sans text-white">
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState }) => setViewState(viewState as unknown as MapViewState)}
        controller={true}
        layers={layers}
        getTooltip={({ object }) => 
          object ? `Hex ID: ${object.h3_hexagon_id}\nSeverity Class: ${object.ri_class}\nContained Points: ${object.aggregated_count || 1}` : null
        }
      >
        <MapGL 
          mapStyle={MAP_STYLE} 
          style={{ width: '100vw', height: '100vh' }}
          reuseMaps
        />
      </DeckGL>

      <div className="absolute top-6 left-6 w-96 bg-zinc-900/90 backdrop-blur-md border border-zinc-700 rounded-xl p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-blue-600 rounded-lg">
            <MapPin size={24} className="text-white" />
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
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded bg-green-500"></div>
              <span>Class 0: Smooth / Optimal</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded bg-yellow-500"></div>
              <span>Class 1: Moderate / Degrading</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded bg-orange-500"></div>
              <span>Class 2: Rough / Sealing Req.</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded bg-red-500"></div>
              <span>Class 3: Severe / Failing</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}