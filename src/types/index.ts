export interface SensorSnapshot {
  x: number[];
  y: number[];
  z: number[];
}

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
  raw_sensor_snapshot?: SensorSnapshot | null;
  [key: string]: unknown;
}

export interface HexTelemetryDetail {
  id: number;
  h3_hexagon_id: string;
  timestamp: number;
  speed_kmh: number;
  ri_class: number;
  device_alias: string | null;
  z_mean: number | null;
  z_variance: number | null;
  raw_sensor_snapshot: SensorSnapshot | null;
  gps_accuracy_m: number | null;
  total_samples: number;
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