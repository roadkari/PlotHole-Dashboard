import React, { useState } from 'react';
import { Hexagon, Search, Loader, Info } from 'lucide-react';
import type { MapViewState } from '@deck.gl/core';
import { VIEW_OPTIONS, SEVERITY_CONFIG, PANEL } from '../../constants';

interface ControlPanelProps {
  totalAnomalies: number;
  loading: boolean;
  viewState: MapViewState;
  setViewState: React.Dispatch<React.SetStateAction<MapViewState>>;
  activeView: string;
  setActiveView: (view: string) => void;
  activeSeverities: number[];
  setActiveSeverities: React.Dispatch<React.SetStateAction<number[]>>;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  totalAnomalies, loading, viewState, setViewState, activeView, setActiveView, activeSeverities, setActiveSeverities
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  return (
    <div className={`absolute top-6 left-6 w-85 ${PANEL} rounded-2xl overflow-hidden`}>
      {/* ── Header ── */}
      <div className="px-5 pt-5 pb-4 border-b border-zinc-800/60">
        <div className="flex items-center gap-3">
          <div className="relative w-15 h-15 flex items-center justify-center">
            <img
              src="/PlotHole.svg"
              className="animate-[spin_8s_linear_infinite]"
              alt="Logo"
            />
          </div>
          <div className="flex-1">
            <h1 className="text-3xl">PlotHole</h1>
            <p className="text-[11px] text-zinc-500 mt-0.5">Predictive Pavement Profilometry</p>
          </div>
          {/* Live hex count badge */}
          <div className="flex flex-col items-center justify-center relative w-11 h-11" title="Total active anomalies">
            <Hexagon size={38} className={`text-blue-500/60 fill-blue-500/10 ${loading ? 'animate-[spin_500ms_linear_infinite]' : ''}`} strokeWidth={1.5} />
            <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold text-blue-400 tabular-nums">
              {loading ? '···' : totalAnomalies}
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
  );
};
