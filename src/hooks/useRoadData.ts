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

    const fetchTelemetry = async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      try {
        const { data: firstPage, count, error } = await supabase
          .from(activeView)
          .select('*', { count: 'exact' })
          .order('h3_hexagon_id', { ascending: true })
          .range(0, PAGE_SIZE - 1);

        if (error) {
          console.error('Error fetching data:', error);
          return;
        }

        if (!firstPage || firstPage.length === 0) {
          if (!isCancelled) setRawData([]);
          return;
        }

        let allTelemetry = firstPage as HexData[];
        const pageSize = firstPage.length;

        if (count && count > pageSize) {
          const pageRequests = [];
          for (let from = pageSize; from < count; from += pageSize) {
            const to = Math.min(from + pageSize - 1, count - 1);
            pageRequests.push(
              supabase
                .from(activeView)
                .select('*')
                .order('h3_hexagon_id', { ascending: true })
                .range(from, to)
            );
          }

          const responses = await Promise.all(pageRequests);
          for (const res of responses) {
            if (res.error) {
              console.error('Error fetching telemetry page:', res.error);
            } else if (res.data) {
              allTelemetry = allTelemetry.concat(res.data as HexData[]);
            }
          }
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