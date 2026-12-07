/**
 * File Name: InsurerCustomerService.ts
 * Project: Mobile Driver Analytics System
 * Description: Retrieves authorized customer information,
 * saved trip summaries, and driving scores.
 * User Story: US13
 */

import { supabase } from '../supabase';

export type CustomerTripSummary = {
  start_time: string;
  end_time: string | null;
  distance_km: number | null;
  duration_seconds: number | null;
  driving_score?: number | null;
};

export type InsurerCustomerDetails = {
  customer: {
    full_name: string | null;
    email: string | null;
  };
  trips: CustomerTripSummary[];
};

export async function getInsurerCustomerDetails(
  driverId: string,
): Promise<InsurerCustomerDetails> {
  if (!driverId.trim()) {
    throw new Error('Customer ID is required.');
  }

  const { data, error } = await supabase.rpc(
    'get_insurer_customer_details',
    {
      p_driver_id: driverId,
    },
  );

  if (error) {
    if (error.code === '42501') {
      throw new Error(
        'Access denied. The customer may not have active consent.',
      );
    }

    throw new Error(
      error.message ||
        'Unable to load customer details.',
    );
  }

  if (
    !data ||
    !data.customer ||
    !Array.isArray(data.trips)
  ) {
    throw new Error(
      'Invalid customer details response.',
    );
  }

  return data as InsurerCustomerDetails;
}