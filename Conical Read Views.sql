-- 1. Latest state per unique H3 cell
CREATE OR REPLACE VIEW view_latest_road_state AS
SELECT DISTINCT ON (h3_hexagon_id) id,
    h3_hexagon_id,
    "timestamp",
    speed_kmh,
    ri_class,
    device_alias,
    z_mean,
    z_variance,
    raw_sensor_snapshot
FROM road_events
ORDER BY h3_hexagon_id, "timestamp" DESC;

-- 2. Rounded mean severity per unique H3 cell (.5 rounds up in Postgres)
CREATE OR REPLACE VIEW view_average_road_state AS
SELECT h3_hexagon_id,
    (round(avg(ri_class)))::integer AS ri_class,
    (round((avg(speed_kmh))::numeric, 1))::real AS speed_kmh,
    count(*) AS total_samples,
    max("timestamp") AS "timestamp"
FROM road_events
GROUP BY h3_hexagon_id;

-- 3. Maximum historical severity per unique H3 cell
CREATE OR REPLACE VIEW view_worst_case_road_state AS
SELECT h3_hexagon_id,
    max(ri_class) AS ri_class,
    (round((avg(speed_kmh))::numeric, 1))::real AS speed_kmh,
    count(*) AS total_samples,
    max("timestamp") AS "timestamp"
FROM road_events
GROUP BY h3_hexagon_id;


-- Client Aggregation Rules
-- PostgREST caps queries at 1,000 rows; clients MUST use deterministic keyset pagination on h3_hexagon_id.

-- Bulk map fetches MUST omit raw_sensor_snapshot; fetch waveforms on demand by id or h3_hexagon_id.

-- Zoomed-out parent H3 rollups MUST match the active view (latest by newest timestamp, average by total_samples-weighted mean, worst_case by max).