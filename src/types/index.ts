export interface HexData {
  h3_hexagon_id: string;
  ri_class: number;
  aggregated_count?: number;
  isTarget?: boolean;
  timestamp?: number;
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

export interface MapStyleDef {
  label: string;
  thumbnail: string;
  style: any;
}

export interface PlaybackState {
  isPlaying: boolean;
  currentTimestamp: number;
  minTimestamp: number;
  maxTimestamp: number;
  speedMultiplier: number;
}