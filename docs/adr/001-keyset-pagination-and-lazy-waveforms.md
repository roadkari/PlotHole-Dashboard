# ADR-001: Keyset Pagination and Lazy-Loaded Sensor Waveforms

- **Status:** Accepted
- **Date:** 2026-12-15

## Context
Supabase PostgREST silently caps unbounded `.select('*')` queries at 1,000 rows. Once `road_events` exceeded 8,558 unique H3 cells, `view_latest_road_state` truncated at page 1, and parallel `OFFSET` pagination timed out (`57014`) due to `DISTINCT ON` sorting combined with large `raw_sensor_snapshot` JSONB blobs.

## Decision
1. Add composite index `idx_road_events_h3_ts (h3_hexagon_id, "timestamp" DESC)`.
2. Paginate all views sequentially via keyset pagination (`.order('h3_hexagon_id').gt('h3_hexagon_id', lastHexId).limit(1000)`).
3. Exclude `raw_sensor_snapshot` from bulk `view_latest_road_state` queries and lazy-load it on hover/click.

## Consequences
All three views load 100% of unique hexagons reliably without timeouts. Hover waveform charts require a dedicated single-row fetch when inspecting a cell.