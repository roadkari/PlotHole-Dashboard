import { getResolution } from 'h3-js';
import type { RasterOverlayDef } from '../types';

export const makeRasterStyle = (
  tiles: string[],
  attribution: string,
  sourceMaxZoom = 18,
  overlays: RasterOverlayDef[] = []
): any => {
  const sources: Record<string, any> = {
    'base-tiles': {
      type: 'raster',
      tiles,
      tileSize: 256,
      maxzoom: sourceMaxZoom,
      attribution,
    },
  };

  const layers: any[] = [
    {
      id: 'base-tiles-layer',
      type: 'raster',
      source: 'base-tiles',
      minzoom: 0,
      maxzoom: 24,
    },
  ];

  for (const overlay of overlays) {
    const sourceId = `overlay-source-${overlay.id}`;
    sources[sourceId] = {
      type: 'raster',
      tiles: overlay.tiles,
      tileSize: 256,
      maxzoom: overlay.sourceMaxZoom,
    };
    layers.push({
      id: `overlay-layer-${overlay.id}`,
      type: 'raster',
      source: sourceId,
      minzoom: 0,
      maxzoom: 24,
      paint: {
        'raster-opacity': overlay.opacity ?? 1,
      },
    });
  }

  return {
    version: 8,
    sources,
    layers,
  };
};

interface H3ZoomStep {
  res: number;
  minZoom: number;
  targetZoom: number;
}

// Guaranteed invariant: getH3ResForZoom(step.targetZoom) === step.res
const H3_ZOOM_STEPS: readonly H3ZoomStep[] = [
  { res: 4, minZoom: 0, targetZoom: 8.5 },
  { res: 5, minZoom: 9.5, targetZoom: 10.1 },
  { res: 6, minZoom: 10.7, targetZoom: 11.3 },
  { res: 7, minZoom: 11.9, targetZoom: 12.5 },
  { res: 8, minZoom: 13.1, targetZoom: 13.7 },
  { res: 9, minZoom: 14.3, targetZoom: 14.9 },
  { res: 10, minZoom: 15.4, targetZoom: 15.9 },
  { res: 11, minZoom: 16.4, targetZoom: 16.9 },
  { res: 12, minZoom: 17.3, targetZoom: 17.7 },
  { res: 13, minZoom: 18.1, targetZoom: 18.5 },
  { res: 14, minZoom: 18.9, targetZoom: 19.5 },
];

export const getH3ResForZoom = (zoom: number): number => {
  for (let i = H3_ZOOM_STEPS.length - 1; i >= 0; i--) {
    if (zoom >= H3_ZOOM_STEPS[i].minZoom) {
      return H3_ZOOM_STEPS[i].res;
    }
  }
  return 4;
};

export const getZoomForH3Res = (res: number): number => {
  const clamped = Math.max(4, Math.min(14, res));
  return H3_ZOOM_STEPS.find((step) => step.res === clamped)?.targetZoom ?? 19.5;
};

/**
 * Computes the next linear zoom step when clicking any hexagon:
 * - Clicking a child hex (e.g., Res 5 inside Res 4) promotes that Res 5 hex to the active parent (revealing Res 6 children).
 * - Clicking a parent hex advances one resolution deeper (currentRes + 1).
 * - Returns null when already at Res 14 (click should inspect/pin instead of zooming).
 */
export const getNextHexZoomStep = (
  clickedHexId: string,
  currentZoom: number
): { nextRes: number; targetZoom: number } | null => {
  const clickedRes = getResolution(clickedHexId);
  if (clickedRes >= 14) return null;

  const currentParentRes = getH3ResForZoom(currentZoom);
  const nextRes =
    clickedRes > currentParentRes
      ? Math.min(clickedRes, 14)
      : Math.min(currentParentRes + 1, 14);

  return {
    nextRes,
    targetZoom: getZoomForH3Res(nextRes),
  };
};

export const formatCoordinates = (lat: number, lng: number): string =>
  `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

export const computeScale = (zoom: number, latitude: number): { label: string; widthPx: number } => {
  const metersPerPx = (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / Math.pow(2, zoom);
  const niceDistances = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  const targetMeters = metersPerPx * 120;

  let bestDist = niceDistances[0];
  for (const d of niceDistances) {
    if (d <= targetMeters * 1.5) bestDist = d;
  }

  const widthPx = Math.max(40, Math.min(200, Math.round(bestDist / metersPerPx)));
  const label = bestDist >= 1000 ? `${bestDist / 1000} km` : `${bestDist} m`;
  return { label, widthPx };
};