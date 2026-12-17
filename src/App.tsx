import { useState, useCallback, useEffect, useRef } from 'react';
import DeckGL from '@deck.gl/react';
import { FlyToInterpolator } from '@deck.gl/core';
import type { MapViewState, PickingInfo } from '@deck.gl/core';
import { Map as MapGL } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { cellToLatLng } from 'h3-js';

import { useRoadData } from './hooks/useRoadData';
import { getMapLayers } from './components/Map/MapLayers';
import { HoverTooltip } from './components/UI/HoverTooltip';
import { SelectedHexCard } from './components/UI/SelectedHexCard';
import { RightControls } from './components/UI/RightControls';
import { BottomLeftControls } from './components/UI/BottomLeftControls';
import { ControlPanel } from './components/UI/ControlPanel';

import { computeScale, getNextHexZoomStep, formatCoordinates } from './utils/mapUtils';
import { MAP_STYLES } from './constants';
import type { MapStyleKey, HoverInfo, HexData } from './types';

export default function App() {
  const [activeView, setActiveView] = useState('view_latest_road_state');
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [selectedHex, setSelectedHex] = useState<HexData | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [activeMapStyle, setActiveMapStyle] = useState<MapStyleKey>('standard');
  const [layerPickerOpen, setLayerPickerOpen] = useState(false);
  const [tilesLoaded, setTilesLoaded] = useState(true);
  const [activeSeverities, setActiveSeverities] = useState<number[]>([0, 1, 2, 3]);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const mapRef = useRef<any>(null);

  const [viewState, setViewState] = useState<MapViewState>({
    longitude: 72.8777,
    latitude: 19.076,
    zoom: 18,
    minZoom: 3,
    maxZoom: 21,
    pitch: 45,
    bearing: 0,
  });

  const { loading, filteredData, hierarchicalData } = useRoadData(
    activeView,
    activeSeverities,
    viewState,
    setViewState
  );

  // Clear stale tooltip & pinned selection when switching aggregation views
  const handleActiveViewChange = useCallback((nextView: string) => {
    setHoverInfo(null);
    setSelectedHex(null);
    setActiveView(nextView);
  }, []);

  const onHover = useCallback((info: PickingInfo) => {
    if (info.object) {
      setHoverInfo({
        object: info.object as HexData,
        x: info.x,
        y: info.y,
      });
    } else {
      setHoverInfo(null);
    }
  }, []);

  const handleMapClick = useCallback(
    (info: PickingInfo, event: any) => {
      const hex = info.object as HexData | undefined;
      if (!hex?.h3_hexagon_id) {
        setSelectedHex(null);
        return;
      } else {
        setHoverInfo(null);
        setSelectedHex(hex);
      }

      const isShiftClick = Boolean(event?.srcEvent?.shiftKey);
      const nextStep = isShiftClick ? null : getNextHexZoomStep(hex.h3_hexagon_id, viewState.zoom);

      if (nextStep) {
        const [lat, lng] = cellToLatLng(hex.h3_hexagon_id);
        setSelectedHex(null);
        setHoverInfo(null);
        setViewState((prev) => ({
          ...prev,
          longitude: lng,
          latitude: lat,
          zoom: nextStep.targetZoom,
          transitionDuration: 700,
          transitionInterpolator: new FlyToInterpolator(),
        }));
      } else {
        setSelectedHex(hex);
      }
    },
    [viewState.zoom]
  );

  // Press "C" while hovering any hexagon to copy its coordinates
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'c' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!hoverInfo?.object?.h3_hexagon_id) return;

      const [lat, lng] = cellToLatLng(hoverInfo.object.h3_hexagon_id);
      const coords = formatCoordinates(lat, lng);

      navigator.clipboard?.writeText(coords).then(() => {
        setCopyToast(`Copied ${coords}`);
        setTimeout(() => setCopyToast(null), 1800);
      }).catch(() => {});
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hoverInfo]);

  const layers = getMapLayers(filteredData, hierarchicalData, userLocation, onHover);
  const scale = computeScale(viewState.zoom, viewState.latitude);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-zinc-900 font-sans text-white">
      <div
        className="absolute inset-0"
        onContextMenu={(e) => e.preventDefault()}
        onMouseLeave={() => setHoverInfo(null)}
      >
        <DeckGL
          viewState={viewState}
          onViewStateChange={({ viewState: nextViewState }) =>
            setViewState(nextViewState as unknown as MapViewState)
          }
          onClick={handleMapClick}
          getCursor={({ isHovering, isDragging }) =>
            isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'
          }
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
      </div>

      <HoverTooltip hoverInfo={hoverInfo} />

      {selectedHex && (
        <SelectedHexCard
          hex={selectedHex}
          activeView={activeView}
          onClose={() => setSelectedHex(null)}
          onInteract={() => setHoverInfo(null)}
        />
      )}

      {copyToast && (
        <div className="pointer-events-none absolute top-18 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-full bg-zinc-950/95 border border-blue-500/40 text-xs font-mono text-blue-300 shadow-lg">
          {copyToast}
        </div>
      )}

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
        totalAnomalies={hierarchicalData.filter((d) => d.isTarget).length}
        loading={loading}
        viewState={viewState}
        setViewState={setViewState as any}
        activeView={activeView}
        setActiveView={handleActiveViewChange}
        activeSeverities={activeSeverities}
        setActiveSeverities={setActiveSeverities}
      />
    </div>
  );
}