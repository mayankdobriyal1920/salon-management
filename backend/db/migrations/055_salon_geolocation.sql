-- 055_salon_geolocation.sql — add geolocation support to salons.
--
-- Adds latitude/longitude columns plus a PostGIS geometry point so salons
-- can be searched by location (e.g. "salons near me" using Google Maps).
-- The geometry column is indexed with GiST for fast distance queries.
--
-- Usage:
--   SELECT id, name, ST_AsText(location) FROM salons;
--   SELECT * FROM salons
--     WHERE ST_DWithin(location::geography, ST_MakePoint(:lng, :lat)::geography, 5000)
--     ORDER BY location <-> ST_MakePoint(:lng, :lat)::geography
--     LIMIT 10;

-- Enable PostGIS extension (idempotent).
CREATE EXTENSION IF NOT EXISTS postgis;

-- Add latitude / longitude columns for display and reverse-geocoding.
ALTER TABLE salons
  ADD COLUMN IF NOT EXISTS latitude  NUMERIC(10, 7),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(11, 7);

-- Add a PostGIS point column (SRID 4326 = WGS 84, used by Google Maps).
ALTER TABLE salons
  ADD COLUMN IF NOT EXISTS location geometry(POINT, 4326);

-- Backfill location from existing lat/lng if any rows already have them.
UPDATE salons
SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
WHERE latitude IS NOT NULL AND longitude IS NOT NULL AND location IS NULL;

-- GiST index for fast radius / nearest-neighbor queries.
CREATE INDEX IF NOT EXISTS salons_location_gist_idx
  ON salons USING GIST (location);

-- B-tree indexes for plain lat/lng lookups.
CREATE INDEX IF NOT EXISTS salons_latitude_idx  ON salons (latitude);
CREATE INDEX IF NOT EXISTS salons_longitude_idx ON salons (longitude);
