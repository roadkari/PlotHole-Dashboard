import { Clock, BarChart3, AlertTriangle } from 'lucide-react';
import type { MapStyleKey, MapStyleDef } from '../types';
import { makeRasterStyle } from '../utils/mapUtils';

export const SEVERITY_CONFIG = [
  {
    label: 'Smooth',
    tag: 'Optimal',
    riRange: 'RI < 1.5',
    summary: 'Even pavement surface with minimal vertical vibration.',
    color: 'rgb(34, 197, 94)',
    bgClass: 'bg-green-500/20',
    textClass: 'text-green-400',
    borderClass: 'border-green-500/35',
  },
  {
    label: 'Moderate',
    tag: 'Degrading',
    riRange: '1.5 ≤ RI < 2.5',
    summary: 'Minor surface wear, light patching, or mild undulations.',
    color: 'rgb(234, 179, 8)',
    bgClass: 'bg-yellow-500/20',
    textClass: 'text-yellow-400',
    borderClass: 'border-yellow-500/35',
  },
  {
    label: 'Rough',
    tag: 'Sealing Req.',
    riRange: '2.5 ≤ RI < 3.5',
    summary: 'Noticeable ruts, cracking, or uneven joints causing clear jolts.',
    color: 'rgb(249, 115, 22)',
    bgClass: 'bg-orange-500/20',
    textClass: 'text-orange-400',
    borderClass: 'border-orange-500/35',
  },
  {
    label: 'Severe',
    tag: 'Failing',
    riRange: 'RI ≥ 3.5',
    summary: 'Deep potholes or structural distress requiring urgent repair.',
    color: 'rgb(239, 68, 68)',
    bgClass: 'bg-red-500/20',
    textClass: 'text-red-400',
    borderClass: 'border-red-500/35',
  },
];

export const VIEW_OPTIONS = [
  {
    key: 'view_latest_road_state',
    label: 'Latest',
    desc: 'Most recent pass',
    summary: 'Shows the newest sensor recording for each hexagon. Best for spotting recent repairs or fresh damage.',
    icon: Clock,
  },
  {
    key: 'view_average_road_state',
    label: 'Average',
    desc: 'Noise reduction',
    summary: 'Averages all historical passes per hexagon (rounded). Smooths out single-pass suspension spikes.',
    icon: BarChart3,
  },
  {
    key: 'view_worst_case_road_state',
    label: 'Worst Case',
    desc: 'Hazard priority',
    summary: 'Highlights the highest severity ever detected in each hexagon. Built for safety triage.',
    icon: AlertTriangle,
  },
] as const;

export const MAP_STYLES: Record<MapStyleKey, MapStyleDef> = {
  standard: {
    label: 'Standard',
    thumbnail: 'https://tile.openstreetmap.org/5/15/10.png',
    style: makeRasterStyle(
      ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      '\u00a9 OpenStreetMap contributors',
      19
    ),
  },
  dark: {
    label: 'Dark',
    thumbnail: 'https://tile.openstreetmap.org/5/15/10.png',
    style: {
      version: 8,
      sources: {
        'osm-tiles': {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 19,
          attribution: '\u00a9 OpenStreetMap contributors',
        },
      },
      layers: [
        {
          id: 'osm-dark-layer',
          type: 'raster',
          source: 'osm-tiles',
          minzoom: 0,
          maxzoom: 24,
          paint: {
            'raster-brightness-max': 0.25,
            'raster-saturation': -0.8,
            'raster-contrast': 0.5,
          },
        },
      ],
    },
  },
  satellite: {
    label: 'Satellite',
    thumbnail: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/10/15',
    style: makeRasterStyle(
      ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false'],
      '\u00a9 Esri, Maxar, Earthstar Geographics',
      19,
      [
        {
          id: 'esri-roads',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}?blankTile=false'],
          sourceMaxZoom: 19,
          opacity: 0.85,
        },
        {
          id: 'esri-labels',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}?blankTile=false'],
          sourceMaxZoom: 19,
          opacity: 0.95,
        },
      ]
    ),
  },
};

export const PANEL = 'bg-zinc-950/95 backdrop-blur-xl border border-zinc-700/80 shadow-[0_8px_32px_rgba(0,0,0,0.6)]';