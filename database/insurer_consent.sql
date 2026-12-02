
-- Mobile Driver Analytics System
-- Sprint 3 - US11 Manage Insurer Sharing Consent
-- Task #65 - Consent storage and access rules
--
-- Prerequisites:
--   public.profiles and public.trips must already exist.
--
-- IMPORTANT:
--   This script documents the existing Supabase setup.
--   Do not rerun it on the current database.

BEGIN;

-- 1. Insurance companies
CREATE TABLE public.insurance_companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name TEXT NOT NULL UNIQUE,
    CONSTRAINT valid_company_name
        CHECK (length(trim(company_name)) > 0)
);

-- 2. Associate insurance administrators with a company
ALTER TABLE public.profiles
ADD COLUMN company_id UUID
REFERENCES public.insurance_companies(id);

-- 3. Consent records and history
CREATE TABLE public.sharing_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    driver_id UUID NOT NULL
        REFERENCES public.profiles(id),

    company_id UUID NOT NULL
        REFERENCES public.insurance_companies(id),

    status TEXT NOT NULL DEFAULT 'active',

    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ,

    scope TEXT NOT NULL DEFAULT 'scores_and_trips',

    CONSTRAINT valid_consent_status
        CHECK (status IN ('active', 'revoked')),

    CONSTRAINT valid_consent_scope
        CHECK (scope = 'scores_and_trips'),

    CONSTRAINT valid_consent_timestamps
        CHECK (
            (status = 'active' AND revoked_at IS NULL)
            OR
            (
                status = 'revoked'
                AND revoked_at IS NOT NULL
                AND revoked_at >= granted_at
            )
        )
);

-- Prevent duplicate active consent for the same insurer
CREATE UNIQUE INDEX one_active_consent_per_insurer
ON public.sharing_consents (driver_id, company_id)
WHERE status = 'active';

CREATE INDEX sharing_consents_company_status_idx
ON public.sharing_consents (company_id, status);

-- 4. Private authorization helpers
CREATE SCHEMA IF NOT EXISTS app_private;

REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO authenticated;

CREATE FUNCTION app_private.is_driver()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role = 'Driver'
    );
$$;

CREATE FUNCTION app_private.is_admin_of_insurer(
    p_company_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role = 'InsuranceAdministrator'
          AND company_id = p_company_id
    );
$$;

REVOKE ALL ON FUNCTION app_private.is_driver()
FROM PUBLIC;

REVOKE ALL ON FUNCTION
app_private.is_admin_of_insurer(UUID)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION app_private.is_driver()
TO authenticated;

GRANT EXECUTE ON FUNCTION
app_private.is_admin_of_insurer(UUID)
TO authenticated;

-- 5. Enable Row Level Security
ALTER TABLE public.insurance_companies
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.sharing_consents
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.insurance_companies,
public.sharing_consents
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.insurance_companies
TO authenticated;

GRANT SELECT ON public.sharing_consents
TO authenticated;

GRANT INSERT (driver_id, company_id, scope)
ON public.sharing_consents TO authenticated;

GRANT UPDATE (status, revoked_at)
ON public.sharing_consents TO authenticated;

-- 6. List registered insurers
CREATE POLICY "Authenticated users list insurers"
ON public.insurance_companies
FOR SELECT TO authenticated
USING (true);

-- Drivers view their history.
-- Insurer admins view only active consent for their insurer.
CREATE POLICY "Read permitted consents"
ON public.sharing_consents
FOR SELECT TO authenticated
USING (
    driver_id = (SELECT auth.uid())
    OR (
        status = 'active'
        AND app_private.is_admin_of_insurer(company_id)
    )
);

-- Only drivers can grant their own consent
CREATE POLICY "Drivers grant own consent"
ON public.sharing_consents
FOR INSERT TO authenticated
WITH CHECK (
    driver_id = (SELECT auth.uid())
    AND (SELECT app_private.is_driver())
    AND status = 'active'
    AND revoked_at IS NULL
);

-- Only drivers can revoke their own active consent
CREATE POLICY "Drivers revoke own consent"
ON public.sharing_consents
FOR UPDATE TO authenticated
USING (
    driver_id = (SELECT auth.uid())
    AND (SELECT app_private.is_driver())
    AND status = 'active'
)
WITH CHECK (
    driver_id = (SELECT auth.uid())
    AND (SELECT app_private.is_driver())
    AND status = 'revoked'
    AND revoked_at IS NOT NULL
);

-- 7. Allow insurers to read trips only with active consent
CREATE POLICY "Insurers read consented trips"
ON public.trips
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.sharing_consents sc
        WHERE sc.driver_id = trips.driver_id
          AND sc.status = 'active'
          AND app_private.is_admin_of_insurer(sc.company_id)
    )
);

COMMIT;
