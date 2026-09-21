import { useState, useCallback, useRef } from 'react';
import DeckGL from '@deck.gl/react';
import { Map as MapGL } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapViewState } from '@deck.gl/core';

import { useRoadData } from './hooks/useRoadData';
import { getMapLayers } from './components/Map/MapLayers';
import { HoverTooltip } from './components/UI/HoverTooltip';
import { RightControls } from './components/UI/RightControls';
import { BottomLeftControls } from './components/UI/BottomLeftControls';
import { ControlPanel } from './components/UI/ControlPanel';

import { computeScale } from './utils/mapUtils';
import { MAP_STYLES } from './constants';
import type { MapStyleKey, HoverInfo } from './types';

export default function App() {
  const [activeView, setActiveView] = useState('view_latest_road_state');
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [activeMapStyle, setActiveMapStyle] = useState<MapStyleKey>('standard');
  const [layerPickerOpen, setLayerPickerOpen] = useState(false);
  const [tilesLoaded, setTilesLoaded] = useState(true);
  const [activeSeverities, setActiveSeverities] = useState<number[]>([0, 1, 2, 3]);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const mapRef = useRef<any>(null);

  const [viewState, setViewState] = useState<MapViewState>({
    longitude: 72.8777,
    latitude: 19.0760,
    zoom: 18,
    pitch: 45,
    bearing: 0
  });

  const { loading, rawData, filteredData, hierarchicalData } = useRoadData(
    activeView,
    activeSeverities,
    viewState,
    setViewState
  );

  const onHover = useCallback((info: any) => {
    if (info.object) {
      setHoverInfo({
        object: info.object,
        x: info.x,
        y: info.y
      });
    } else {
      setHoverInfo(null);
    }
  }, []);

  const layers = getMapLayers(filteredData, hierarchicalData, userLocation, onHover);
  const scale = computeScale(viewState.zoom, viewState.latitude);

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

      <HoverTooltip hoverInfo={hoverInfo} />

      <RightControls
        userLocation={userLocation}
        setUserLocation={setUserLocation}
        setViewState={setViewState as any}
        filteredData={filteredData}
        bearing={viewState.bearing ?? 0}
        pitch={viewState.pitch ?? 0}
        layerPickerOpen={layerPickerOpen}
        setLayerPickerOpen={setLayerPickerOpen}
        activeMapStyle={activeMapStyle}
        setActiveMapStyle={setActiveMapStyle}
      />

      <BottomLeftControls
        scale={scale}
        viewState={viewState as any}
        tilesLoaded={tilesLoaded}
      />

      <ControlPanel
        totalAnomalies={hierarchicalData.filter(d => d.isTarget).length}
        loading={loading}
        viewState={viewState}
        setViewState={setViewState as any}
        activeView={activeView}
        setActiveView={setActiveView}
        activeSeverities={activeSeverities}
        setActiveSeverities={setActiveSeverities}
      />
    </div>
  );
}