import React, { useState, useEffect, useRef } from 'react';
import { Hexagon, Search, Loader, X } from 'lucide-react';
import { FlyToInterpolator } from '@deck.gl/core';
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
  totalAnomalies,
  loading,
  setViewState,
  activeView,
  setActiveView,
  activeSeverities,
  setActiveSeverities,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Press "/" anywhere outside an input to focus the centered search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    setIsSearching(true);
    setNotFound(false);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`
      );
      const data = await res.json();

      if (Array.isArray(data) && data.length > 0) {
        setViewState((prev) => ({
          ...prev,
          longitude: parseFloat(data[0].lon),
          latitude: parseFloat(data[0].lat),
          zoom: 16,
          transitionDuration: 1800,
          transitionInterpolator: new FlyToInterpolator(),
        }));
        setSearchQuery('');
        searchInputRef.current?.blur();
      } else {
        setNotFound(true);
        setTimeout(() => setNotFound(false), 2000);
      }
    } catch (err) {
      console.error('Geocoding error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleSeverity = (level: number) => {
    setActiveSeverities((prev) =>
      prev.includes(level) ? prev.filter((x) => x !== level) : [...prev, level]
    );
  };

  const soloSeverity = (level: number) => {
    setActiveSeverities((prev) =>
      prev.length === 1 && prev[0] === level ? [0, 1, 2, 3] : [level]
    );
  };

  return (
    <>
      {/* ── Top-Left: Minimal Brand + Live Anomaly Count ── */}
      <div
        className={`absolute top-4 left-4 z-40 h-11 ${PANEL} rounded-xl px-3 flex items-center gap-2.5 select-none`}
      >
        <img
          src="/PlotHole.svg"
          className="w-6 h-6 animate-[spin_12s_linear_infinite] shrink-0"
          alt="PlotHole"
        />
        <span className="text-sm font-semibold tracking-tight text-zinc-100 hidden md:inline">
          PlotHole
        </span>

        <div className="h-4 w-px bg-zinc-800 shrink-0" />

        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-blue-500/10 border border-blue-500/25">
          <Hexagon
            size={12}
            className={`text-blue-400 ${loading ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
          <span className="font-mono text-[11px] font-semibold text-blue-300 tabular-nums">
            {loading ? '···' : totalAnomalies}
          </span>
        </div>
      </div>

      {/* ── Top-Center: Dedicated Wide Search Bar (No Logo) ── */}
      <form
        onSubmit={handleSearch}
        className={`
          absolute top-4 left-1/2 -translate-x-1/2 z-40
          h-11 w-[min(460px,calc(100vw-13rem))] sm:w-[min(460px,calc(100vw-22rem))]
          ${PANEL} rounded-xl px-3.5 flex items-center gap-2.5
          focus-within:border-blue-500/50 transition-colors
        `}
      >
        <Search size={15} className="text-zinc-400 shrink-0" />
        <input
          ref={searchInputRef}
          type="text"
          placeholder="Search road, highway, or area..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (notFound) setNotFound(false);
          }}
          className="w-full bg-transparent text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none truncate"
        />
        {isSearching && (
          <Loader size={14} className="text-blue-400 animate-spin shrink-0" />
        )}
        {!isSearching && notFound && (
          <span className="text-[11px] font-medium text-amber-400 shrink-0">
            No match
          </span>
        )}
        {!isSearching && !notFound && searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X size={13} />
          </button>
        )}
        {!isSearching && !notFound && !searchQuery && (
          <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-mono text-zinc-500 bg-zinc-900 border border-zinc-800 rounded shrink-0">
            /
          </kbd>
        )}
      </form>

      {/* ── Bottom-Center: Unified Analysis Dock (Views + Severity Coupled) ── */}
      <div
        className={`
          absolute bottom-6 left-1/2 -translate-x-1/2 z-40
          h-11 ${PANEL} rounded-xl p-1 flex items-center gap-1
          max-w-[calc(100vw-2rem)]
        `}
      >
        {/* Aggregation Views */}
        <div className="flex items-center gap-0.5 h-full" role="group" aria-label="Aggregation View">
          {VIEW_OPTIONS.map((opt) => {
            const isActive = activeView === opt.key;
            const IconComp = opt.icon;
            return (
              <div key={opt.key} className="relative group h-full">
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveView(opt.key)}
                  className={`
                    h-full px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium whitespace-nowrap
                    transition-all duration-150 cursor-pointer border
                    ${
                      isActive
                        ? 'bg-blue-500/20 text-blue-300 border-blue-500/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'text-zinc-400 border-transparent hover:text-zinc-200 hover:bg-zinc-800/70'
                    }
                  `}
                >
                  <IconComp
                    size={13}
                    className={isActive ? 'text-blue-400' : 'text-zinc-500'}
                  />
                  <span>{opt.label}</span>
                </button>

                {/* Rich Upward Explanatory Popover */}
                <div
                  role="tooltip"
                  className="
                    pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0
                    transition-all duration-150 delay-150
                    absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-60 z-50
                    rounded-xl border border-zinc-700/80 bg-zinc-950/95 backdrop-blur-xl
                    p-3 shadow-[0_12px_32px_rgba(0,0,0,0.75)] text-left
                  "
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-zinc-100">{opt.label}</span>
                    <span className="text-[10px] font-medium text-blue-400 bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded-md">
                      {opt.desc}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-zinc-400">
                    {opt.summary}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Coupling Divider */}
        <div className="h-5 w-px bg-zinc-700/70 mx-1 shrink-0" />

        {/* Severity Class Filters (Colored Number Badges — No Separate Dots) */}
        <div className="flex items-center gap-1 h-full" role="group" aria-label="Severity Filter">
          {SEVERITY_CONFIG.map((s, i) => {
            const isActive = activeSeverities.includes(i);
            return (
              <div key={i} className="relative group h-full">
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => toggleSeverity(i)}
                  onDoubleClick={() => soloSeverity(i)}
                  className={`
                    h-full px-2 rounded-lg border flex items-center gap-1.5 whitespace-nowrap
                    transition-all duration-150 cursor-pointer select-none
                    ${
                      isActive
                        ? `bg-zinc-900/90 ${s.borderClass} text-zinc-200`
                        : 'bg-transparent border-transparent text-zinc-500 opacity-35 grayscale hover:opacity-75 hover:bg-zinc-900/50'
                    }
                  `}
                >
                  <span
                    className={`
                      w-5 h-5 rounded-md flex items-center justify-center
                      font-mono text-[11px] font-bold border shrink-0
                      ${s.bgClass} ${s.textClass} ${s.borderClass}
                    `}
                    style={{
                      boxShadow: isActive ? `0 0 10px ${s.color.replace('rgb', 'rgba').replace(')', ', 0.25)')}` : 'none',
                    }}
                  >
                    {i}
                  </span>
                  <span className="text-xs font-medium hidden xl:inline">{s.label}</span>
                </button>

                {/* Rich Upward Explanatory Popover */}
                <div
                  role="tooltip"
                  className="
                    pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0
                    transition-all duration-150 delay-150
                    absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-60 z-50
                    rounded-xl border border-zinc-700/80 bg-zinc-950/95 backdrop-blur-xl
                    p-3 shadow-[0_12px_32px_rgba(0,0,0,0.75)] text-left
                  "
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center font-mono text-[10px] font-bold ${s.bgClass} ${s.textClass}`}
                      >
                        {i}
                      </span>
                      <span className="text-xs font-semibold text-zinc-100">{s.label}</span>
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400 bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded">
                      {s.riRange}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-zinc-400 mb-2">
                    {s.summary}
                  </p>
                  <div className="pt-1.5 border-t border-zinc-800/80 flex items-center justify-between text-[10px] text-zinc-500">
                    <span>Click: toggle</span>
                    <span>Double-click: isolate</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};