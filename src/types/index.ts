export interface HexData {
  h3_hexagon_id: string;
  ri_class: number;
  aggregated_count?: number;
  total_samples?: number;
  timestamp?: number;
  speed_kmh?: number;
  device_alias?: string;
  gps_accuracy_m?: number;
  isTarget?: boolean;
  parent_id?: string;
  z_mean?: number;
  z_variance?: number;
  raw_sensor_snapshot?: {
    x: number[];
    y: number[];
    z: number[];
  };
  [key: string]: unknown;
}

export interface HoverInfo {
  object: HexData;
  x: number;
  y: number;
}

export type MapStyleKey = 'standard' | 'dark' | 'satellite';

export interface RasterOverlayDef {
  id: string;
  tiles: string[];
  sourceMaxZoom: number;
  opacity?: number;
}

export interface MapStyleDef {
  label: string;
  thumbnail: string;
  style: any;
}