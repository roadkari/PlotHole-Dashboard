# PlotHole Web Dashboard — Architecture

## Overview
Production municipal dashboard (`https://plothole.in`) for visualizing crowdsourced pavement profilometry telemetry collected by the PlotHole Android app and classified on-device via ONNX.

## Stack & Infrastructure
- **Frontend:** React + Vite + TypeScript (`strict`, `verbatimModuleSyntax`), Tailwind CSS
- **Geospatial Rendering:** Deck.gl + MapLibre GL + `h3-js`
- **Charts & Icons:** Recharts, Lucide React
- **Backend / Realtime:** Supabase (PostgreSQL + PostgREST + Realtime)
- **Hosting & CI/CD:** Vercel (`main` → `plothole.in`), GoDaddy DNS, Husky (`pre-commit`: `npm run lint` via Oxlint; `pre-push`: `npm run build` via `tsc -b && vite build`), GitHub Actions (`.github/workflows/ci.yml`)

## Data Flow
1. **Ingestion (Upstream):** Android app writes classified road events to `public.road_events` at H3 Resolution 14.
2. **Database Aggregation:** Supabase exposes three read views (`view_latest_road_state`, `view_average_road_state`, `view_worst_case_road_state`), backed by composite index `idx_road_events_h3_ts (h3_hexagon_id, "timestamp" DESC)`.
3. **Client Fetching (`src/hooks/useRoadData.ts`):**
   - Uses keyset pagination (`.order('h3_hexagon_id').gt('h3_hexagon_id', lastHexId).limit(1000)`) to bypass PostgREST's 1,000-row cap without offset timeouts.
   - Excludes `raw_sensor_snapshot` from bulk `view_latest_road_state` fetches to keep payloads lightweight.
   - Subscribes to Supabase Realtime `INSERT` events on `road_events` with a 1.5s debounce.
4. **Client-Side Spatial Rollup (`useRoadData.ts`):**
   - Maps current zoom level to a target H3 resolution via `getH3ResForZoom()`.
   - When zoomed out (`targetRes < rawRes`), rolls Res-14 cells into parent hexagons using view-aware logic:
     - **Latest:** Child cell with the newest `timestamp`
     - **Average:** Sample-weighted mean (`total_samples`), rounded via `Math.round()`
     - **Worst Case:** `Math.max(ri_class)`
5. **Filtering & Rendering:** Filters rolled-up hexagons by active severity toggles (`0–3`) and expands parent/child hierarchy for Deck.gl layers (`MapLayers.ts`) and hover inspection (`HoverTooltip.tsx`).

## Active Backlog
- Lazy-load `raw_sensor_snapshot` on hover/click for the Z-axis waveform chart.
- Clear stale tooltip state (`hoverInfo`) on `activeView` switch.
- Expose raw sample count (`total_samples`) alongside child-hex count (`Points`) in tooltip.
- Temporal Playback Slider (Time-Lapse) filtering by `timestamp`.
- GeoJSON / CSV municipal export module.