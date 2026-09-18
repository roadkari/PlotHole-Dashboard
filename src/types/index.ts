export interface HexData {
  h3_hexagon_id: string;
  ri_class: number;
  aggregated_count?: number;
  isTarget?: boolean;
  parent_id?: string;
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
