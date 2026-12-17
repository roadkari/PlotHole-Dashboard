# ADR-003: Collapsible Profilometry Inspector Drawer and Client-Side ONNX Feature Math

- **Status:** Accepted
- **Date:** 2026-12-17

## Context
Following ADR-001, bulk map queries intentionally omit `raw_sensor_snapshot` to prevent PostgREST timeouts and heavy payloads across 8,500+ H3 cells. Hover tooltips are non-interactive (`pointer-events-none`) and cannot host scrollable charts or copy buttons, while full-screen modals obscure the underlying road map. Additionally, double-integrating raw smartphone Z-axis acceleration to claim exact pothole depth in centimeters is physically unreliable due to integration drift and vehicle suspension variance (until ML `v1.0` calibrates depth bounds against the Obstacle-Detailed HDF5 dataset).

## Decision
1. **Lazy-Loaded, Cached Res-14 Inspection (`useHexTelemetry.ts`):** Query `road_events` for `raw_sensor_snapshot`, `gps_accuracy_m`, and exact cell `total_samples` (`count: 'exact'`) only when a user clicks a Res-14 hexagon. Cache responses in memory by `(activeView, h3_hexagon_id)`, ordering by `ri_class DESC, timestamp DESC` in `view_worst_case_road_state` and `timestamp DESC` otherwise.
2. **Progressive Disclosure via Draggable Drawer (`SelectedHexCard.tsx`, `PavementProfileSVG.tsx`):** Render a compact top-right Inspector Drawer showing a data-driven 2D asphalt cross-section labeled honestly as *Dynamic Impact Profile* (with deterministic tier fallback for legacy pre-Room-v4 rows), copyable coordinates/H3 ID, and a folded-by-default **Signal & ONNX Math** accordion. Isolate dragging strictly to the top grip header with viewport clamping and double-click re-docking.
3. **Client-Side ONNX Feature Parity (`profilometryMath.ts`):** Recompute the exact `CONTRACTS.md` Section A.2 `[norm_rms, norm_variance, entropy]` input vector (scaled to the `50 km/h` reference speed) directly in TypeScript from raw `raw_sensor_snapshot.z` and `speed_kmh` rather than storing redundant derived columns in Supabase.
4. **Canvas Interaction Isolation:** Suppress native context menus strictly on the map canvas container for frictionless 3D right-click orbiting, keep `HoverTooltip` at `z-30` (clearing it on canvas leave/drawer hover), style dark overflow with `.dark-scrollbar`, and fold tile-loading status into a fixed-width inline dot in `BottomLeftControls.tsx`.

## Consequences
- Zero impact on initial map load latency or bulk memory footprint.
- Both municipal reviewers (2D visual cross-section) and engineers (3-axis 100 Hz waveform + exact ONNX input features) are served from one unobstructed panel.
- When ML `v1.0` introduces discretized AEKF-UI filtering, `db4` DWT features, or calibrated depth tiers in `CONTRACTS.md` Section A.2, `profilometryMath.ts` must be updated in lockstep to maintain feature parity.