# ADR-002: View-Aware H3 Parent Rollups

- **Status:** Accepted
- **Date:** 2026-12-15

## Context
When zooming out below H3 Resolution 14, `useRoadData.ts` previously merged child cells into parent hexagons using `Math.max(ri_class)` for all views. This caused `Latest` and `Average` views to behave like `Worst Case` whenever a single child cell spiked.

## Decision
Parent rollup logic in `useRoadData.ts` now branches on `activeView`:
- `view_latest_road_state`: inherits `ri_class` from the child cell with the greatest `timestamp`.
- `view_average_road_state`: computes a `total_samples`-weighted mean rounded to the nearest integer.
- `view_worst_case_road_state`: takes `Math.max(ri_class)`.

## Consequences
Zoomed-out regional maps accurately preserve the semantic differences between Latest, Average, and Worst Case assessments.