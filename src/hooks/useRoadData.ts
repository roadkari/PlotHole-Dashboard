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
  setViewState: (viewState: MapViewState | ((prev: MapViewState) => MapViewState)) => void,
  playbackTimestamp?: number | null
) => {
  const [rawData, setRawData] = useState<HexData[]>([]);
  const [loading, setLoading] = useState(true);
  const hasInitialView = useRef(false);

  useEffect(() => {
    const fetchTelemetry = async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      try {
        const { data: telemetry, error } = await supabase
          .from(activeView)
          .select('*');

        if (error) {
          console.error('Error fetching data:', error);
        } else if (telemetry && telemetry.length > 0) {
          setRawData(telemetry as HexData[]);

          if (!hasInitialView.current) {
            hasInitialView.current = true;
            const firstHex = telemetry[0].h3_hexagon_id;
            const [lat, lng] = cellToLatLng(firstHex);

            setViewState({
              longitude: lng,
              latitude: lat,
              zoom: 19,
              pitch: 45,
              bearing: 0
            });
          }
        }
      } catch (err) {
        console.error('Network error:', err);
      } finally {
        if (!isSilent) setLoading(false);
      }
    };

    fetchTelemetry();

    const channel = supabase
      .channel('realtime-road-events')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'road_events' },
        () => {
          fetchTelemetry(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView]);

  const aggregatedData = useMemo(() => {
    if (!rawData.length) return [];

    const targetRes = getH3ResForZoom(viewState.zoom);
    const rawRes = getResolution(rawData[0].h3_hexagon_id);

    if (targetRes >= rawRes) return rawData;

    const parentMap = new Map<string, any>();

    rawData.forEach(point => {
      const parentHex = cellToParent(point.h3_hexagon_id, targetRes);

      if (!parentMap.has(parentHex)) {
        parentMap.set(parentHex, {
          ...point,
          h3_hexagon_id: parentHex,
          aggregated_count: 1
        });
      } else {
        const existing = parentMap.get(parentHex);
        existing.ri_class = Math.max(existing.ri_class, point.ri_class);
        existing.aggregated_count += 1;
        parentMap.set(parentHex, existing);
      }
    });

    return Array.from(parentMap.values());
  }, [rawData, viewState.zoom]);

  const filteredData = useMemo(() => {
    const bySeverity = aggregatedData.filter(d => activeSeverities.includes(d.ri_class));
    if (playbackTimestamp != null) {
      return bySeverity.filter(item => (item.timestamp ?? 0) <= playbackTimestamp);
    }
    return bySeverity;
  }, [aggregatedData, activeSeverities, playbackTimestamp]);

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

  const { minTimestamp, maxTimestamp } = useMemo(() => {
    if (!rawData.length) return { minTimestamp: 0, maxTimestamp: 0 };
    let min = Infinity;
    let max = -Infinity;
    for (const d of rawData) {
      if (d.timestamp != null) {
        if (d.timestamp < min) min = d.timestamp;
        if (d.timestamp > max) max = d.timestamp;
      }
    }
    if (!isFinite(min)) return { minTimestamp: 0, maxTimestamp: 0 };
    return { minTimestamp: min, maxTimestamp: max };
  }, [rawData]);

  return { loading, rawData, aggregatedData, filteredData, hierarchicalData, minTimestamp, maxTimestamp };
};