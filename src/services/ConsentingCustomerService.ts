
/**
 * File Name: ConsentingCustomerService.ts
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US12 / AB#57
 * Task: AB#64
 *
 * Securely retrieves customers with active consent for
 * the authenticated insurance administrator's company
 * through a Supabase RPC function.
 */

import { supabase } from '../supabase';
import { getUserProfile } from './UserProfileService';

export interface ConsentingCustomer {
  driverId: string;
  fullName: string;
  email: string | null;
  grantedAt: string;
  scope: string;
}

export const INSURANCE_ADMIN_ROLE =
  'InsuranceAdministrator';

export async function getConsentingCustomers():
  Promise<ConsentingCustomer[]> {

  // Step 1: Retrieve the authenticated user's profile.
  const profile = await getUserProfile();

  // Step 2: Reject unauthorized users.
  if (profile.role !== INSURANCE_ADMIN_ROLE) {
    throw new Error('Administrator access required.');
  }

  if (!profile.companyId) {
    throw new Error('No insurance company assigned.');
  }

  // Step 3: Retrieve authorized consenting customers.
  // The database function independently verifies:
  // - Authentication
  // - Administrator role
  // - Insurance company membership
  // - Active consent
  // - Revocation status
  // - Consent scope
  const { data, error } = await supabase.rpc(
    'get_consenting_customers'
  );

  if (error) {
    throw new Error(
      'Unable to retrieve consenting customers.'
    );
  }

  // Step 4: Validate the returned response.
  if (!Array.isArray(data)) {
    throw new Error(
      'Invalid customer response.'
    );
  }

  const results: ConsentingCustomer[] = [];
  const seenDriverIds = new Set<string>();

  // Step 5: Convert database fields into application fields.
  for (const customer of data) {

    if (
      !customer ||
      typeof customer !== 'object' ||
      typeof customer.driver_id !== 'string' ||
      !customer.driver_id.trim() ||
      typeof customer.granted_at !== 'string' ||
      !customer.granted_at.trim() ||
      customer.scope !== 'scores_and_trips'
    ) {
      throw new Error('Invalid customer response.');
    }

    // Additional protection against duplicate customers.
    if (seenDriverIds.has(customer.driver_id)) {
      continue;
    }

    seenDriverIds.add(customer.driver_id);

    results.push({
      driverId: customer.driver_id,

      fullName:
        typeof customer.full_name === 'string' &&
        customer.full_name.trim()
          ? customer.full_name
          : 'Unknown Customer',

      email:
        typeof customer.email === 'string'
          ? customer.email
          : null,

      grantedAt: customer.granted_at,

      scope: customer.scope,
    });
  }

  // Step 6: Sort customers alphabetically.
  return results.sort((first, second) =>
    first.fullName.localeCompare(second.fullName),
  );
}
