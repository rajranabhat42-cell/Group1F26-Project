
-- Project: Mobile Driver Analytics System
-- User Story: US13
-- Retrieves authorized customer information and
-- calculates driving scores for saved trips.
--
-- Academic scoring policy:
-- At least 90% road speed limit coverage is required.
-- Vehicle speed and required acceleration data must
-- be complete. Unmatched limits are not fabricated.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_insurer_customer_details(
    p_driver_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$

DECLARE
    v_customer jsonb;
    v_trips jsonb;

BEGIN

    -- Require authentication and active consent
    -- for the administrator's insurance company.
    IF auth.uid() IS NULL
        OR p_driver_id IS NULL
        OR NOT EXISTS (
            SELECT 1
            FROM public.sharing_consents sc
            WHERE sc.driver_id = p_driver_id
                AND sc.status = 'active'
                AND sc.revoked_at IS NULL
                AND sc.scope = 'scores_and_trips'
                AND app_private.is_admin_of_insurer(
                    sc.company_id
                )
        )
    THEN
        RAISE EXCEPTION 'Access denied'
            USING ERRCODE = '42501';
    END IF;

    -- Retrieve authorized customer information.
    SELECT jsonb_build_object(
        'full_name', p.full_name,
        'email', p.email
    )
    INTO v_customer
    FROM public.profiles p
    WHERE p.id = p_driver_id
        AND p.role = 'Driver';

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Customer not found or access denied'
            USING ERRCODE = '42501';
    END IF;

    -- Retrieve and analyze saved measurements.
    WITH ordered_samples AS (
        SELECT
            s.*,
            row_number() OVER (
                PARTITION BY s.trip_id
                ORDER BY s.sequence_no
            ) AS sample_number
        FROM public.trip_samples s
        JOIN public.trips t
            ON t.id = s.trip_id
        WHERE t.driver_id = p_driver_id
    ),

    analysis AS (
        SELECT
            trip_id,
            count(*) AS n,

            -- Validate GPS measurements.
            bool_and(
                latitude IS NOT NULL
                AND latitude BETWEEN -90 AND 90
                AND longitude IS NOT NULL
                AND longitude BETWEEN -180 AND 180
                AND recorded_at IS NOT NULL
                AND isfinite(recorded_at)
            ) AS valid_coordinates,

            -- Vehicle speed measurements must be complete.
            bool_and(
                speed_kmh IS NOT NULL
                AND speed_kmh >= 0
                AND speed_kmh < 'Infinity'::numeric
            ) AS vehicle_speed_complete,

            -- Count measurements with usable road limits.
            count(*) FILTER (
                WHERE speed_kmh IS NOT NULL
                    AND speed_kmh >= 0
                    AND speed_kmh < 'Infinity'::numeric
                    AND road_speed_limit_kmh IS NOT NULL
                    AND road_speed_limit_kmh > 0
                    AND speed_limit_source IS NOT NULL
                    AND btrim(speed_limit_source) <> ''
            ) AS matched_speed_samples,

            -- The first measurement does not require
            -- acceleration because there is no previous
            -- measurement to calculate it from.
            bool_and(
                sample_number = 1
                OR (
                    acceleration_mps2 IS NOT NULL
                    AND acceleration_mps2 >
                        '-Infinity'::numeric
                    AND acceleration_mps2 <
                        'Infinity'::numeric
                )
            ) AS acceleration_complete,

            -- Count speeding only where usable road
            -- speed limit information is available.
            count(*) FILTER (
                WHERE speed_kmh IS NOT NULL
                    AND speed_kmh >= 0
                    AND speed_kmh < 'Infinity'::numeric
                    AND road_speed_limit_kmh IS NOT NULL
                    AND road_speed_limit_kmh > 0
                    AND speed_limit_source IS NOT NULL
                    AND btrim(speed_limit_source) <> ''
                    AND speed_kmh >
                        road_speed_limit_kmh::numeric
                        + 10 + 0.000001
            ) AS speeding_count,

            -- Harsh braking threshold: -3 m/s².
            count(*) FILTER (
                WHERE acceleration_mps2 <= -3
                    AND acceleration_mps2 >
                        '-Infinity'::numeric
            ) AS braking_count,

            -- Rapid acceleration threshold: 3 m/s².
            count(*) FILTER (
                WHERE acceleration_mps2 >= 3
                    AND acceleration_mps2 <
                        'Infinity'::numeric
            ) AS acceleration_count

        FROM ordered_samples
        GROUP BY trip_id
    )

    -- Retrieve trip summaries and calculate scores
    -- using the same rules as the driver application.
    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'start_time', t.start_time,
                'end_time', t.end_time,
                'distance_km', t.distance_km,
                'duration_seconds', t.duration_seconds,

                'driving_score',
                CASE

                    -- Incomplete or insufficient trip data
                    -- must not produce a numerical score.
                    WHEN t.recording_status = 'incomplete'
                        OR coalesce(a.n, 0) < 2
                        OR a.valid_coordinates IS NOT TRUE
                        OR a.vehicle_speed_complete IS NOT TRUE
                        OR a.acceleration_complete IS NOT TRUE

                        -- Require at least 90% coverage.
                        -- Integer arithmetic avoids rounding
                        -- errors near the threshold.
                        OR a.matched_speed_samples * 10
                            < a.n * 9

                    THEN NULL

                    -- Existing score-v1 deduction rules.
                    ELSE (
                        100
                        - least(a.speeding_count * 5, 40)
                        - least(a.braking_count * 4, 30)
                        - least(a.acceleration_count * 3, 30)
                    )::integer

                END
            )
            ORDER BY t.start_time DESC
        ),
        '[]'::jsonb
    )

    INTO v_trips

    FROM public.trips t
    LEFT JOIN analysis a
        ON a.trip_id = t.id

    WHERE t.driver_id = p_driver_id;

    RETURN jsonb_build_object(
        'customer', v_customer,
        'trips', v_trips
    );

END;

$function$;

-- Restrict execution to authenticated users.
-- The function independently verifies authorization
-- and active customer consent.
REVOKE EXECUTE
ON FUNCTION public.get_insurer_customer_details(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.get_insurer_customer_details(uuid)
TO authenticated;

COMMIT;
