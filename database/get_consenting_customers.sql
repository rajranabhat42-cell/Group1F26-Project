
-- Mobile Driver Analytics System
-- US12 / AB#57
-- Task: AB#64
-- Author: Kadeema Wakha
--
-- Retrieves consenting customers belonging to
-- the authenticated insurance administrator's company.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_consenting_customers()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_company_id uuid;
    v_customers jsonb;
BEGIN
    -- Step 1: Require authentication.
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '42501';
    END IF;

    -- Step 2: Retrieve the administrator's company.
    SELECT p.company_id
    INTO v_company_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'InsuranceAdministrator';

    -- Step 3: Reject unauthorized users.
    IF NOT FOUND OR v_company_id IS NULL THEN
        RAISE EXCEPTION 'Administrator access required'
            USING ERRCODE = '42501';
    END IF;

    -- Step 4: Verify administrator membership using
    -- the existing database authorization function.
    IF NOT app_private.is_admin_of_insurer(v_company_id) THEN
        RAISE EXCEPTION 'Access denied'
            USING ERRCODE = '42501';
    END IF;

    -- Step 5: Retrieve only authorized customers.
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'driver_id', customer.driver_id,
                'full_name', customer.full_name,
                'email', customer.email,
                'granted_at', customer.granted_at,
                'scope', customer.scope
            )
            ORDER BY
                customer.full_name,
                customer.driver_id
        ),
        '[]'::jsonb
    )
    INTO v_customers
    FROM (
        SELECT DISTINCT ON (sc.driver_id)
            sc.driver_id,
            p.full_name,
            p.email,
            sc.granted_at,
            sc.scope
        FROM public.sharing_consents sc
        INNER JOIN public.profiles p
            ON p.id = sc.driver_id
        WHERE sc.company_id = v_company_id
          AND sc.status = 'active'
          AND sc.revoked_at IS NULL
          AND sc.scope = 'scores_and_trips'
          AND p.role = 'Driver'
        ORDER BY
            sc.driver_id,
            sc.granted_at DESC,
            sc.id DESC
    ) AS customer;

    -- Step 6: Return the authorized customer list.
    RETURN v_customers;
END;
$function$;

-- Prevent unauthorized execution.
REVOKE ALL ON FUNCTION
    public.get_consenting_customers()
FROM PUBLIC, anon;

-- Allow authenticated users to call the function.
-- Administrator authorization is enforced internally.
GRANT EXECUTE ON FUNCTION
    public.get_consenting_customers()
TO authenticated;

COMMIT;
