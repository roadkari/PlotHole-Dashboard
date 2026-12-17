import type { SensorSnapshot } from '../types';

const GRAVITY_MS2 = 9.80665;
const REF_SPEED_KMH = 50.0;
const WINDOW_DURATION_S = 0.5; // 50 samples @ 100 Hz

export interface ProfilometryMetrics {
  rawRms: number;
  rawMean: number;
  rawVariance: number;
  normScalar: number;
  normRms: number;
  normVariance: number;
  entropy: number;
  peakAbsMs2: number;
  peakG: number;
  peakToPeakMs2: number;
  peakIndex: number;
  windowSpanMeters: number;
  sampleCount: number;
}

/**
 * Safely normalizes raw_sensor_snapshot whether PostgREST returns native JSONB
 * or a legacy stringified JSON payload.
 */
export const parseSensorSnapshot = (raw: unknown): SensorSnapshot | null => {
  if (!raw) return null;

  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (typeof candidate !== 'object' || candidate === null) return null;

  const obj = candidate as Record<string, unknown>;
  const isNumArray = (arr: unknown): arr is number[] =>
    Array.isArray(arr) && arr.length > 0 && arr.every((v) => typeof v === 'number' && Number.isFinite(v));

  if (!isNumArray(obj.z)) return null;

  return {
    x: isNumArray(obj.x) ? obj.x : new Array(obj.z.length).fill(0),
    y: isNumArray(obj.y) ? obj.y : new Array(obj.z.length).fill(0),
    z: obj.z,
  };
};

/**
 * Computes exact ONNX input features (CONTRACTS.md Section A.2) and physical
 * vertical-shock metrics from a gravity-free 100 Hz Z-axis window.
 */
export const computeProfilometryMetrics = (
  zSamples: number[],
  speedKmh: number
): ProfilometryMetrics | null => {
  const n = zSamples.length;
  if (n === 0) return null;

  let sum = 0;
  let sumSq = 0;
  let minVal = zSamples[0];
  let maxVal = zSamples[0];
  let peakAbsMs2 = 0;
  let peakIndex = 0;

  for (let i = 0; i < n; i++) {
    const v = zSamples[i];
    sum += v;
    sumSq += v * v;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;

    const absV = Math.abs(v);
    if (absV > peakAbsMs2) {
      peakAbsMs2 = absV;
      peakIndex = i;
    }
  }

  const rawMean = sum / n;
  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const diff = zSamples[i] - rawMean;
    varSum += diff * diff;
  }

  const rawRms = Math.sqrt(sumSq / n);
  const rawVariance = varSum / n;

  // Section A.2: Velocity normalization to 50 km/h reference speed (1.0 km/h C++ floor)
  const safeSpeed = Number.isFinite(speedKmh) ? speedKmh : REF_SPEED_KMH;
  const normScalar = REF_SPEED_KMH / Math.max(safeSpeed, 1.0);
  const normRms = rawRms * normScalar;
  const normVariance = rawVariance * normScalar * normScalar;

  // Section A.2: Scale-invariant energy entropy
  let entropy = 0;
  if (sumSq > 0) {
    for (let i = 0; i < n; i++) {
      const p = (zSamples[i] * zSamples[i]) / sumSq;
      if (p > 0) {
        entropy -= p * Math.log(p);
      }
    }
  }

  return {
    rawRms,
    rawMean,
    rawVariance,
    normScalar,
    normRms,
    normVariance,
    entropy,
    peakAbsMs2,
    peakG: peakAbsMs2 / GRAVITY_MS2,
    peakToPeakMs2: maxVal - minVal,
    peakIndex,
    windowSpanMeters: (Math.max(safeSpeed, 0) / 3.6) * WINDOW_DURATION_S,
    sampleCount: n,
  };
};

export const formatEventTimestamp = (epochMs: number): string => {
  if (!Number.isFinite(epochMs)) return 'Unknown';
  return new Date(epochMs).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};