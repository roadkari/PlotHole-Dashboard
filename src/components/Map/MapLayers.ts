import { H3HexagonLayer } from '@deck.gl/geo-layers';
import { TextLayer, ScatterplotLayer } from '@deck.gl/layers';
import { cellToLatLng } from 'h3-js';
import type { HexData } from '../../types';

export const getMapLayers = (
  filteredData: HexData[],
  hierarchicalData: HexData[],
  userLocation: { lat: number; lng: number } | null,
  onHover: (info: any) => void
) => {
  return [
    // Layer 1: The large parent hexagon (Flat 2D Zone)
    new H3HexagonLayer({
      id: 'h3-hexagon-layer-parent',
      data: filteredData,
      pickable: true,
      wireframe: false,
      stroked: true,
      filled: true,
      extruded: false,
      getHexagon: (d: any) => d.h3_hexagon_id,
      getFillColor: (d: any) => {
        let color: [number, number, number];
        switch (d.ri_class) {
          case 0: color = [34, 197, 94]; break;
          case 1: color = [234, 179, 8]; break;
          case 2: color = [249, 115, 22]; break;
          case 3: color = [239, 68, 68]; break;
          default: color = [100, 116, 139]; break;
        }
        return [color[0], color[1], color[2], 100] as [number, number, number, number];
      },
      getLineColor: [0, 0, 0, 150] as [number, number, number, number],
      lineWidthMinPixels: 2,
      parameters: { depthTest: false }, // Guarantee overlay on top of basemap without z-fighting
      onHover
    }),

    // Layer 2: The small empty child hexagons (Flat 2D Wireframes)
    new H3HexagonLayer({
      id: 'h3-hexagon-layer-children-empty',
      data: hierarchicalData.filter((d: any) => !d.isTarget),
      pickable: true,
      wireframe: false,
      stroked: true,
      filled: true,
      extruded: false,
      getHexagon: (d: any) => d.h3_hexagon_id,
      getFillColor: [0, 0, 0, 0] as [number, number, number, number], // Fully transparent
      getLineColor: [0, 0, 0, 120] as [number, number, number, number],
      lineWidthMinPixels: 1,
      parameters: { depthTest: false }, // Guarantee overlay on top of parent zone
      onHover
    }),

    // Layer 3: The actual pothole targets (3D Towers)
    new H3HexagonLayer({
      id: 'h3-hexagon-layer-children-target',
      data: hierarchicalData.filter((d: any) => d.isTarget),
      pickable: true,
      wireframe: true,
      filled: true,
      extruded: true,
      coverage: 0.85,
      elevationScale: 5,
      getElevation: (d: any) => {
        let baseElev = 1;
        switch (d.ri_class) {
          case 0: baseElev = 1; break;
          case 1: baseElev = 4; break;
          case 2: baseElev = 10; break;
          case 3: baseElev = 20; break;
        }
        return baseElev * 2;
      },
      getHexagon: (d: any) => d.h3_hexagon_id,
      getFillColor: (d: any) => {
        let color: [number, number, number];
        switch (d.ri_class) {
          case 0: color = [34, 197, 94]; break;
          case 1: color = [234, 179, 8]; break;
          case 2: color = [249, 115, 22]; break;
          case 3: color = [239, 68, 68]; break;
          default: color = [100, 116, 139]; break;
        }
        return [Math.floor(color[0] * 0.4), Math.floor(color[1] * 0.4), Math.floor(color[2] * 0.4), 255] as [number, number, number, number];
      },
      getLineColor: [0, 0, 0, 200] as [number, number, number, number],
      lineWidthMinPixels: 1,
      onHover
    }),
    new TextLayer({
      id: 'h3-text-layer',
      data: filteredData,
      getPosition: (d: HexData) => {
        const [lat, lng] = cellToLatLng(d.h3_hexagon_id);
        return [lng, lat, 2]; // Place it at the base inside the hexagon
      },
      getText: (d: HexData) => d.ri_class.toString(),
      getSize: 24,
      getColor: [255, 255, 255, 255],
      getAngle: 0,
      getTextAnchor: 'middle',
      getAlignmentBaseline: 'center',
      billboard: true, // This ensures it stays upright to the user's viewport
      fontFamily: 'Inter, sans-serif',
      fontWeight: 'bold',
      parameters: { depthTest: false }, // Disables depth testing so it's always visible even inside the 3D hexagon
    }),
    ...(userLocation ? [
      new ScatterplotLayer({
        id: 'user-location-ring',
        data: [userLocation],
        getPosition: (d: any) => [d.lng, d.lat, 1],
        getFillColor: [59, 130, 246, 40],
        getRadius: 30,
        radiusUnits: 'pixels',
        pickable: false,
        parameters: { depthTest: false },
      }),
      new ScatterplotLayer({
        id: 'user-location-dot',
        data: [userLocation],
        getPosition: (d: any) => [d.lng, d.lat, 2],
        getFillColor: [59, 130, 246, 255],
        getLineColor: [255, 255, 255, 255],
        lineWidthMinPixels: 2,
        getRadius: 8,
        radiusUnits: 'pixels',
        pickable: false,
        parameters: { depthTest: false },
      })
    ] : [])
  ];
};
