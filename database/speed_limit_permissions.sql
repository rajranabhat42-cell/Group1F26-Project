-- Project: Mobile Driver Analytics System
-- User Story: US09
-- Allows authenticated drivers to enrich their own
-- saved trip samples with road speed limit information.
--
-- Requires existing trip ownership RLS policies.
-- Intended for the academic prototype.

BEGIN;

GRANT UPDATE (
    road_speed_limit_kmh,
    speed_limit_source
)
ON TABLE public.trip_samples
TO authenticated;

COMMIT;