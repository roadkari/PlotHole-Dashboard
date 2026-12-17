import { useState, useEffect } from 'react';
import { getResolution } from 'h3-js';
import { supabase } from '../lib/supabase';
import type { HexTelemetryDetail } from '../types';
import { parseSensorSnapshot } from '../utils/profilometryMath';

const telemetryCache = new Map<string, HexTelemetryDetail>();

interface UseHexTelemetryResult {
  detail: HexTelemetryDetail | null;
  loading: boolean;
  error: string | null;
}

export const useHexTelemetry = (
  hexId: string | null,
  activeView: string
): UseHexTelemetryResult => {
  const [state, setState] = useState<{
    cacheKey: string | null;
    detail: HexTelemetryDetail | null;
    error: string | null;
  }>({
    cacheKey: null,
    detail: null,
    error: null,
  });

  const isRes14 = Boolean(hexId && getResolution(hexId) === 14);
  const cacheKey = isRes14 && hexId ? `${activeView}:${hexId}` : null;
  const cached = cacheKey ? telemetryCache.get(cacheKey) ?? null : null;

  useEffect(() => {
    if (!cacheKey || !hexId || telemetryCache.has(cacheKey)) {
      return;
    }

    let isCancelled = false;

    const fetchDetail = async () => {
      try {
        let query = supabase
          .from('road_events')
          .select(
            'id, h3_hexagon_id, timestamp, speed_kmh, ri_class, device_alias, z_mean, z_variance, raw_sensor_snapshot, gps_accuracy_m',
            { count: 'exact' }
          )
          .eq('h3_hexagon_id', hexId)
          .gte('ri_class', 0)
          .lte('ri_class', 3);

        if (activeView === 'view_worst_case_road_state') {
          query = query
            .order('ri_class', { ascending: false })
            .order('timestamp', { ascending: false });
        } else {
          query = query.order('timestamp', { ascending: false });
        }

        const { data, count, error } = await query.limit(1);

        if (isCancelled) return;

        if (error) {
          setState({ cacheKey, detail: null, error: error.message });
          return;
        }

        const row = data?.[0];
        if (!row) {
          setState({ cacheKey, detail: null, error: 'No sensor trace found for this cell.' });
          return;
        }

        const parsed: HexTelemetryDetail = {
          id: Number(row.id),
          h3_hexagon_id: String(row.h3_hexagon_id),
          timestamp: Number(row.timestamp),
          speed_kmh: Number(row.speed_kmh ?? 0),
          ri_class: Number(row.ri_class),
          device_alias: row.device_alias ?? null,
          z_mean: row.z_mean != null ? Number(row.z_mean) : null,
          z_variance: row.z_variance != null ? Number(row.z_variance) : null,
          raw_sensor_snapshot: parseSensorSnapshot(row.raw_sensor_snapshot),
          gps_accuracy_m: row.gps_accuracy_m != null ? Number(row.gps_accuracy_m) : null,
          total_samples: count ?? 1,
        };

        telemetryCache.set(cacheKey, parsed);
        setState({ cacheKey, detail: parsed, error: null });
      } catch {
        if (!isCancelled) {
          setState({ cacheKey, detail: null, error: 'Failed to load sensor trace.' });
        }
      }
    };

    fetchDetail();

    return () => {
      isCancelled = true;
    };
  }, [cacheKey, hexId, activeView]);

  if (!cacheKey) {
    return { detail: null, loading: false, error: null };
  }

  if (cached) {
    return { detail: cached, loading: false, error: null };
  }

  const resolvedForCurrentKey = state.cacheKey === cacheKey;

  return {
    detail: resolvedForCurrentKey ? state.detail : null,
    loading: !resolvedForCurrentKey,
    error: resolvedForCurrentKey ? state.error : null,
  };
};