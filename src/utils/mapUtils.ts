export const makeRasterStyle = (tiles: string[], attribution: string, maxzoom = 19): any => ({
  version: 8,
  sources: {
    'base-tiles': { type: 'raster', tiles, tileSize: 256, attribution }
  },
  layers: [
    { id: 'base-tiles-layer', type: 'raster', source: 'base-tiles', minzoom: 0, maxzoom }
  ]
});

export const getH3ResForZoom = (zoom: number): number => {
  if (zoom > 18) return 14;
  if (zoom > 16) return 12;
  if (zoom > 14) return 10;
  if (zoom > 12) return 8;
  if (zoom > 10) return 6;
  return 4;
};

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
