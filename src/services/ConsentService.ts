
import { supabase } from '../supabase';

export type InsuranceCompany = {
  id: string;
  company_name: string;
};

export type SharingConsent = {
  id: string;
  driver_id: string;
  company_id: string;
  status: 'active' | 'revoked';
  scope: string;
  granted_at: string;
  revoked_at: string | null;
};

async function getCurrentDriverId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    throw error;
  }

  if (!data.user) {
    throw new Error('You must be logged in to manage consent.');
  }

  return data.user.id;
}

// Load available insurers and the driver's active permissions.
export async function getSharingSettings() {
  const driverId = await getCurrentDriverId();

  const [companiesResult, consentsResult] = await Promise.all([
    supabase
      .from('insurance_companies')
      .select('id, company_name')
      .order('company_name'),

    supabase
      .from('sharing_consents')
      .select('*')
      .eq('driver_id', driverId)
      .eq('status', 'active'),
  ]);

  if (companiesResult.error) {
    throw companiesResult.error;
  }

  if (consentsResult.error) {
    throw consentsResult.error;
  }

  return {
    companies: (companiesResult.data ?? []) as InsuranceCompany[],
    consents: (consentsResult.data ?? []) as SharingConsent[],
  };
}

// Grant permission to a selected insurer.
export async function grantSharingConsent(
  companyId: string,
): Promise<void> {
  const driverId = await getCurrentDriverId();

  const { error } = await supabase
    .from('sharing_consents')
    .insert({
      driver_id: driverId,
      company_id: companyId,
      scope: 'scores_and_trips',
    });

  if (error) {
    // An existing active grant is already the desired state.
    if (error.code === '23505') {
      const { data, error: checkError } = await supabase
        .from('sharing_consents')
        .select('id')
        .eq('driver_id', driverId)
        .eq('company_id', companyId)
        .eq('status', 'active')
        .maybeSingle();

      if (checkError) {
        throw checkError;
      }

      if (data) {
        return;
      }
    }

    throw error;
  }
}

// Revoke the driver's active permission.
export async function revokeSharingConsent(
  companyId: string,
): Promise<void> {
  const driverId = await getCurrentDriverId();

  const { error } = await supabase
    .from('sharing_consents')
    .update({
      status: 'revoked',
      revoked_at: new Date().toISOString(),
    })
    .eq('driver_id', driverId)
    .eq('company_id', companyId)
    .eq('status', 'active');

  if (error) {
    throw error;
  }
}
