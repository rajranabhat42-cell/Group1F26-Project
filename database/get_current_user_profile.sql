
-- Mobile Driver Analytics System
-- US12 / AB#57
-- Author: Kadeema Wakha
--
-- Securely retrieves the authenticated user's profile
-- for role-based navigation.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_current_user_profile()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_profile jsonb;
BEGIN
    -- Require authentication.
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '42501';
    END IF;

    -- Retrieve only the authenticated user's profile.
    SELECT jsonb_build_object(
        'id', p.id,
        'role', p.role,
        'company_id', p.company_id
    )
    INTO v_profile
    FROM public.profiles p
    WHERE p.id = auth.uid();

    -- Reject missing profiles.
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found'
            USING ERRCODE = '42501';
    END IF;

    RETURN v_profile;
END;
$function$;

-- Prevent unauthorized execution.
REVOKE ALL ON FUNCTION
    public.get_current_user_profile()
FROM PUBLIC, anon;

-- Allow authenticated users only.
GRANT EXECUTE ON FUNCTION
    public.get_current_user_profile()
TO authenticated;

COMMIT;
