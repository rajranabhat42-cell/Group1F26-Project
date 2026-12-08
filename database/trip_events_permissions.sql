-- Allow authenticated drivers to read and insert
-- their own driving events.
--
-- Existing row-level security policies restrict
-- access to trips belonging to the current user.

ALTER TABLE public.trip_events
ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT
ON TABLE public.trip_events
TO authenticated;