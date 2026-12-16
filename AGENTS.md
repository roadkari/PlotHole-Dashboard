# AGENTS.md — PlotHole Web Dashboard

Production municipal road-profilometry dashboard (`https://plothole.in`). React + Vite + TypeScript + Deck.gl + MapLibre GL + `h3-js` + Supabase.

## Context Docs (Read Before Architectural Changes)
- `ARCHITECTURE.md` — Data flow, zoom rollups, and active backlog.
- `CONTRACTS.md` — Canonical Supabase views, schema, and cross-repo interfaces.
- `docs/adr/` — Accepted design decisions; do not revert documented choices.

## Commands (Run From Repo Root)
- Install: `npm ci`
- Dev server: `npm run dev`
- Lint (Oxlint): `npm run lint`
- Typecheck & Production Build: `npm run build` (`tsc -b && vite build`)

## Always
- Run `npm run lint && npm run build` and verify zero errors/warnings before finishing any task.
- Use explicit `import type { ... }` for TypeScript types/interfaces (`verbatimModuleSyntax` is enabled).
- Keep Supabase reads paginated via deterministic keyset pagination on `h3_hexagon_id` (PostgREST caps unbounded queries at 1,000 rows).
- Preserve view-aware H3 parent rollup logic in `src/hooks/useRoadData.ts` (`latest` by newest timestamp, `average` by `total_samples`-weighted mean, `worst_case` by `max`).
- Preserve the debounced Supabase Realtime subscription on `road_events`.
- Work on feature branches (`feature/*`, `fix/*`, `chore/*`); never commit directly to `main`.

## Never
- Never fetch `raw_sensor_snapshot` in bulk map queries (lazy-load per inspected hexagon only).
- Never revert parent rollups in `useRoadData.ts` to global `Math.max()`.
- Never edit `CONTRACTS.md` Section A or Section B without explicit confirmation from ML/Android.
- Never commit `.env` files, API keys, or silence TypeScript/Oxlint checks with `@ts-ignore` or `eslint-disable` unless strictly justified.
- Never add `.github/` or `.husky/` to `.gitignore`.