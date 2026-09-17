import { useState, useEffect } from 'react';
import DeckGL from '@deck.gl/react';
import { Map } from 'react-map-gl/maplibre';
import { H3HexagonLayer } from '@deck.gl/geo-layers';
import { MapPin, Layers, Info } from 'lucide-react';
import { supabase } from './lib/supabase';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapViewState } from '@deck.gl/core';

// Using CARTO Dark Matter for a high-contrast free basemap
const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

const INITIAL_VIEW_STATE: MapViewState = {
  longitude: 72.8777,
  latitude: 19.0760,
  zoom: 12,
  pitch: 45,
  bearing: 0
};

export default function App() {
  const [data, setData] = useState<any[]>([]);
  const [activeView, setActiveView] = useState('view_latest_road_state');
  const [loading, setLoading] = useState(true);

  // Fetch data from Supabase whenever the selected view changes
  useEffect(() => {
    const fetchTelemetry = async () => {
      setLoading(true);
      const { data: telemetry, error } = await supabase
        .from(activeView)
        .select('*');

      if (error) {
        console.error('Error fetching data:', error);
      } else {
        setData(telemetry || []);
      }
      setLoading(false);
    };

    fetchTelemetry();
  }, [activeView]);

  // Deck.gl H3 Layer Configuration
  const layers = [
    new H3HexagonLayer({
      id: 'h3-hexagon-layer',
      data,
      pickable: true,
      wireframe: false,
      filled: true,
      extruded: false, // Set to true if you eventually want 3D height
      getHexagon: (d) => d.h3_hexagon_id,
      getFillColor: (d) => {
        // Colors corresponding to your "RailNav" specifications
        switch (d.ri_class) {
          case 0: return [34, 197, 94, 200];   // Green (Smooth)
          case 1: return [234, 179, 8, 200];   // Yellow (Moderate)
          case 2: return [249, 115, 22, 200];  // Orange (Rough)
          case 3: return [239, 68, 68, 200];   // Red (Severe)
          default: return [100, 116, 139, 200];// Gray (Unknown)
        }
      }
    })
  ];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-zinc-900 font-sans text-white">
      {/* MAP LAYER */}
      <DeckGL
        initialViewState={INITIAL_VIEW_STATE}
        controller={true}
        layers={layers}
        getTooltip={({ object }) => 
          object && `Hex ID: ${object.h3_hexagon_id}\nSeverity Class: ${object.ri_class}\nSpeed: ${object.speed_kmh} km/h`
        }
      >
        <Map mapStyle={MAP_STYLE} />
      </DeckGL>

      {/* DASHBOARD UI OVERLAY */}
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

        {/* View Toggle */}
        <div className="mb-6">
          <label className="flex items-center gap-2 text-sm font-medium text-zinc-300 mb-2">
            <Layers size={16} />
            Data Aggregation View
          </label>
          <select 
            className="w-full bg-zinc-800 border border-zinc-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2.5"
            value={activeView}
            onChange={(e) => setActiveView(e.target.value)}
          >
            <option value="view_latest_road_state">Latest Assessment (Raw)</option>
            <option value="view_average_road_state">Historical Average (Noise Reduction)</option>
            <option value="view_worst_case_road_state">Worst-Case Severity (Hazard Priority)</option>
          </select>
        </div>

        {/* Status indicator */}
        <div className="flex items-center justify-between mb-6 text-sm">
          <span className="text-zinc-400">Active Datapoints:</span>
          {loading ? (
            <span className="text-blue-400 animate-pulse">Fetching...</span>
          ) : (
            <span className="font-mono bg-zinc-800 px-2 py-1 rounded border border-zinc-700">
              {data.length} cells
            </span>
          )}
        </div>

        {/* Legend */}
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