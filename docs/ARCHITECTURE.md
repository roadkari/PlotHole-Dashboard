# PlotHole Web Dashboard — Architecture

## Overview
Production municipal dashboard (`https://plothole.in`) for visualizing crowdsourced pavement profilometry telemetry collected by the PlotHole Android app (`v1.3.0+`) and classified on-device via ONNX.

## Stack & Infrastructure
- **Frontend:** React + Vite + TypeScript (`strict`, `verbatimModuleSyntax`), Tailwind CSS
- **Geospatial Rendering:** Deck.gl + MapLibre GL + `h3-js` (Esri Hybrid Satellite with `?blankTile=false` source overzoom locking + OSM Standard/Dark)
- **Charts & Icons:** Recharts, Lucide React
- **Backend / Realtime:** Supabase (PostgreSQL + PostgREST + Realtime)
- **Hosting & CI/CD:** Vercel (`main` → `plothole.in`), GoDaddy DNS, Husky (`pre-commit`: `npm run lint` via Oxlint; `pre-push`: `npm run build` via `tsc -b && vite build`), GitHub Actions (`.github/workflows/ci.yml`)

## Data Flow
1. **Ingestion (Upstream):** Android `v1.3.0+` writes deduplicated (`UNIQUE (device_id, timestamp)`), 100 Hz / 50%-overlap, linearly GPS-interpolated road events to `public.road_events` at H3 Resolution 14 with `gps_accuracy_m`.
2. **Database Aggregation:** Supabase exposes three sentinel-guarded read views (`view_latest_road_state`, `view_average_road_state`, `view_worst_case_road_state`), filtering `ri_class BETWEEN 0 AND 3 AND h3_hexagon_id <> 'INVALID_H3'` and backed by composite index `idx_road_events_h3_ts (h3_hexagon_id, "timestamp" DESC)`.
3. **Bulk Client Fetching (`src/hooks/useRoadData.ts`):**
   - Uses deterministic keyset pagination (`.order('h3_hexagon_id').gt('h3_hexagon_id', lastHexId).limit(1000)`) to bypass PostgREST's 1,000-row cap without offset timeouts.
   - Excludes `raw_sensor_snapshot` and `gps_accuracy_m` from bulk fetches to keep initial map loads fast.
   - Subscribes to Supabase Realtime `INSERT` events on `road_events` with a 1.5 s debounce.
4. **Client-Side Spatial Rollup & Navigation (`useRoadData.ts`, `mapUtils.ts`):**
   - Maps zoom levels linearly across every H3 resolution from Res 4 to Res 14 (`H3_ZOOM_STEPS`).
   - Rolls zoomed-out Res-14 cells into parent hexagons using view-aware logic (`Latest` by newest `timestamp`, `Average` by `total_samples`-weighted mean, `Worst Case` by `Math.max`).
   - Clicking any hex below Res 14 steps linearly (`Res N → Res N + 1`) via `FlyToInterpolator`.
5. **HUD & Map Rendering (`MapLayers.ts`, `ControlPanel.tsx`, `BottomLeftControls.tsx`, `HoverTooltip.tsx`):**
   - Renders a 3-anchor floating HUD (top-left brand/count pill, centered `/` search bar, and coupled bottom-center Analysis Dock with colored numeric severity badges and glass popovers).
   - Scopes right-click suppression to the map canvas container for smooth 3D orbiting and clears `z-30` hover tooltips on canvas leave or HUD interaction.
6. **On-Demand Profilometry Inspection (`useHexTelemetry.ts`, `profilometryMath.ts`, `SelectedHexCard.tsx`, `PavementProfileSVG.tsx`):**
   - Clicking a Res-14 cell (or `Shift+Click` at any resolution) opens a header-grip draggable, viewport-clamped Inspector Drawer.
   - Lazy-loads and caches `raw_sensor_snapshot`, `gps_accuracy_m`, and exact `total_samples` per `(activeView, h3_hexagon_id)`.
   - Renders a data-driven 2D asphalt impact profile (`PavementProfileSVG`) and a folded-by-default **Signal & ONNX Math** accordion computing Section A.2 `[norm_rms, norm_variance, entropy]` features alongside an interactive 3-axis Recharts waveform.

## Active Backlog
- Evaluate highway spatial gap continuity (Req 3) once live Android `v1.3.0` interpolated traces land in Supabase.
- OSRM Map Matching road-snapping pipeline (`snapped_h3_hexagon_id` + `gps_accuracy_m` backend backfill, Req 2).
- Temporal Playback Slider (Time-Lapse) filtering by `timestamp`.
- GeoJSON / CSV municipal export module.
- Mobile-responsive HUD & touch layout (bottom-bar breakpoint wrapping, narrow-screen status bar spacing, collapsible filter sheet, touch-friendly inspector sheet).