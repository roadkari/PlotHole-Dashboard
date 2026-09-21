import React, { type CSSProperties } from 'react';
import { LocateFixed, Hexagon, Navigation2, Map as MapIcon } from 'lucide-react';
import { cellToLatLng } from 'h3-js';
import type { MapViewState } from '@deck.gl/core';
import type { HexData, MapStyleKey } from '../../types';
import { MAP_STYLES, PANEL } from '../../constants';

interface RightControlsProps {
  userLocation: { lat: number; lng: number } | null;
  setUserLocation: (loc: { lat: number; lng: number }) => void;
  setViewState: React.Dispatch<React.SetStateAction<MapViewState>>;
  filteredData: HexData[];
  bearing: number;
  pitch: number;
  layerPickerOpen: boolean;
  setLayerPickerOpen: (open: boolean) => void;
  activeMapStyle: MapStyleKey;
  setActiveMapStyle: (style: MapStyleKey) => void;
}

export const RightControls: React.FC<RightControlsProps> = ({
  userLocation, setUserLocation, setViewState, filteredData, bearing, pitch,
  layerPickerOpen, setLayerPickerOpen, activeMapStyle, setActiveMapStyle
}) => {
  const resetNorth = () => {
    setViewState(prev => ({ ...prev, bearing: 0, pitch: 0 }));
  };

  return (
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
  );
};
