import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { cellToLatLng, cellToParent, getResolution, cellToChildren } from 'h3-js';
import type { MapViewState } from '@deck.gl/core';
import { getH3ResForZoom } from '../utils/mapUtils';
import type { HexData } from '../types';

export const useRoadData = (
  activeView: string,
  activeSeverities: number[],
  viewState: MapViewState,
  setViewState: (viewState: MapViewState | ((prev: MapViewState) => MapViewState)) => void
) => {
  const [rawData, setRawData] = useState<HexData[]>([]);
  const [loading, setLoading] = useState(true);
  const hasInitialView = useRef(false);

  useEffect(() => {
    let isCancelled = false;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const PAGE_SIZE = 1000;

    const selectColumns =
      activeView === 'view_latest_road_state'
        ? 'id, h3_hexagon_id, timestamp, speed_kmh, ri_class, device_alias, z_mean, z_variance'
        : '*';

    const fetchTelemetry = async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      try {
        const allTelemetry: HexData[] = [];
        let lastHexId: string | null = null;

        while (!isCancelled) {
          let query = supabase
            .from(activeView)
            .select(selectColumns)
            .order('h3_hexagon_id', { ascending: true })
            .limit(PAGE_SIZE);

          if (lastHexId) {
            query = query.gt('h3_hexagon_id', lastHexId);
          }

          const { data, error } = await query;

          if (error) {
            console.error('Error fetching telemetry page:', error);
            break;
          }

          if (!data || data.length === 0) break;

          const page = data as unknown as HexData[];
          allTelemetry.push(...page);

          if (page.length < PAGE_SIZE) break;
          lastHexId = page[page.length - 1].h3_hexagon_id;
        }

        if (isCancelled) return;

        setRawData(allTelemetry);

        if (!hasInitialView.current && allTelemetry.length > 0) {
          hasInitialView.current = true;
          const firstHex = allTelemetry[0].h3_hexagon_id;
          const [lat, lng] = cellToLatLng(firstHex);

          setViewState({
            longitude: lng,
            latitude: lat,
            zoom: 19,
            pitch: 45,
            bearing: 0
          });
        }
      } catch (err) {
        console.error('Network error:', err);
      } finally {
        if (!isSilent && !isCancelled) setLoading(false);
      }
    };

    fetchTelemetry();

    const channel = supabase
      .channel('realtime-road-events')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'road_events' },
        () => {
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            fetchTelemetry(true);
          }, 1500);
        }
      )
      .subscribe();

    return () => {
      isCancelled = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView]);

  const aggregatedData = useMemo(() => {
    if (!rawData.length) return [];

    const targetRes = getH3ResForZoom(viewState.zoom);
    const rawRes = getResolution(rawData[0].h3_hexagon_id);

    if (targetRes >= rawRes) return rawData;

    interface ParentBucket {
      rep: HexData;
      aggregated_count: number;
      weightedSum: number;
      totalWeight: number;
      maxClass: number;
      latestTs: number;
      latestClass: number;
    }

    const parentMap = new Map<string, ParentBucket>();

    rawData.forEach(point => {
      const parentHex = cellToParent(point.h3_hexagon_id, targetRes);
      const weight = (point as HexData & { total_samples?: number }).total_samples ?? 1;
      const ts = point.timestamp ? Number(point.timestamp) : 0;

      const existing = parentMap.get(parentHex);
      if (!existing) {
        parentMap.set(parentHex, {
          rep: { ...point, h3_hexagon_id: parentHex },
          aggregated_count: 1,
          weightedSum: point.ri_class * weight,
          totalWeight: weight,
          maxClass: point.ri_class,
          latestTs: ts,
          latestClass: point.ri_class
        });
      } else {
        existing.aggregated_count += 1;
        existing.weightedSum += point.ri_class * weight;
        existing.totalWeight += weight;
        existing.maxClass = Math.max(existing.maxClass, point.ri_class);

        if (ts >= existing.latestTs) {
          existing.latestTs = ts;
          existing.latestClass = point.ri_class;
        }
      }
    });

    return Array.from(parentMap.values()).map(bucket => {
      let ri_class = bucket.maxClass;

      if (activeView === 'view_average_road_state') {
        ri_class = Math.round(bucket.weightedSum / bucket.totalWeight);
      } else if (activeView === 'view_latest_road_state') {
        ri_class = bucket.latestClass;
      }

      return {
        ...bucket.rep,
        ri_class,
        aggregated_count: bucket.aggregated_count
      };
    });
  }, [rawData, viewState.zoom, activeView]);

  const filteredData = useMemo(() => {
    return aggregatedData.filter(d => activeSeverities.includes(d.ri_class));
  }, [aggregatedData, activeSeverities]);

  const hierarchicalData = useMemo(() => {
    if (!filteredData.length || !rawData.length) return [];

    const targetRes = getResolution(filteredData[0].h3_hexagon_id);
    const rawRes = getResolution(rawData[0].h3_hexagon_id);
    const childRes = Math.min(targetRes + 1, rawRes);

    if (targetRes === childRes) return filteredData.map(d => ({ ...d, isTarget: true }));

    const childMap = new Set<string>();
    rawData.forEach(point => {
      if (activeSeverities.includes(point.ri_class)) {
        try {
          const childHex = cellToParent(point.h3_hexagon_id, childRes);
          childMap.add(childHex);
        } catch {
          childMap.add(point.h3_hexagon_id);
        }
      }
    });

    const result = [];
    for (const parent of filteredData) {
      try {
        const children = cellToChildren(parent.h3_hexagon_id, childRes);
        for (const childHex of children) {
          result.push({
            ...parent,
            h3_hexagon_id: childHex,
            isTarget: childMap.has(childHex),
            parent_id: parent.h3_hexagon_id
          });
        }
      } catch {
        result.push({ ...parent, isTarget: true });
      }
    }
    return result;
  }, [filteredData, rawData, activeSeverities]);

  return { loading, rawData, aggregatedData, filteredData, hierarchicalData };
};