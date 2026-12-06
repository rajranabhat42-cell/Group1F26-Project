
/**
 * File Name: UserProfileService.ts
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US12 / AB#57
 *
 * Securely retrieves the authenticated user's profile
 * through a Supabase RPC function for role-based navigation.
 */

import { supabase } from '../supabase';

export type UserRole =
  | 'Driver'
  | 'InsuranceAdministrator';

export interface UserProfile {
  id: string;
  role: UserRole;
  companyId: string | null;
}

export async function getUserProfile():
  Promise<UserProfile> {

  // Verify that the user is authenticated.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Authentication required.');
  }

  // Retrieve the profile through the secure database function.
  const { data, error } = await supabase.rpc(
    'get_current_user_profile'
  );

  if (
    error ||
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error('Unable to retrieve user profile.');
  }

  // Verify that the returned profile belongs to the user.
  if (data.id !== user.id) {
    throw new Error('Unable to retrieve user profile.');
  }

  // Verify that the user has a supported role.
  if (
    data.role !== 'Driver' &&
    data.role !== 'InsuranceAdministrator'
  ) {
    throw new Error('Unsupported user role.');
  }

  // Insurance administrators must belong to a company.
  if (
    data.role === 'InsuranceAdministrator' &&
    (
      typeof data.company_id !== 'string' ||
      !data.company_id.trim()
    )
  ) {
    throw new Error('No insurance company assigned.');
  }

  // Return the profile for role-based navigation.
  return {
    id: data.id,
    role: data.role,
    companyId:
      typeof data.company_id === 'string'
        ? data.company_id
        : null,
  };
}
