
import { supabase } from '../supabase';

import type {
  DrivingSample,
} from './TripRecordingManager';

import {
  enrichSavedTripSpeedLimits,
} from './SpeedLimitLookupService';

import {
  calculateTripStatistics,
} from './TripStatisticsService';

export type SavedRecordingStatus =
  | 'stopped'
  | 'incomplete';

// Enable only during controlled development testing
// with simulated GPS routes.
const ENABLE_SIMULATED_ROUTE_LOOKUP = __DEV__;

export interface TripSaveRequest {
  tripId: string;
  startedAt: number;
  endedAt: number;
  distanceKm: number | null;
  timeZone: string;
  samples: DrivingSample[];
  recordingStatus?: SavedRecordingStatus;
}

/**
 * Save a trip and its GPS measurements atomically.
 * Reuse the original UUID on every retry.
 */
export async function saveRecordedTrip(
  trip: TripSaveRequest,
): Promise<void> {
  // Calculate distance using the same service
  // used by Trip Details and Trip Comparison.
  const statistics =
    calculateTripStatistics(trip.samples);

  const distanceKm =
    typeof trip.distanceKm === 'number' &&
    Number.isFinite(trip.distanceKm) &&
    trip.distanceKm >= 0
      ? trip.distanceKm
      : statistics.totalSamples >= 2
        ? statistics.distanceKm
        : null;

  const { data, error } = await supabase.rpc(
    'save_recorded_trip_v2',
    {
      p_trip_id: trip.tripId,

      p_started_at: new Date(
        trip.startedAt,
      ).toISOString(),

      p_ended_at: new Date(
        trip.endedAt,
      ).toISOString(),

      p_time_zone: trip.timeZone,

      p_distance_km: distanceKm,

      p_samples: trip.samples,

      p_recording_status:
        trip.recordingStatus ?? 'stopped',
    },
  );

  if (error) {
    throw new Error(
      `Unable to save trip: ${error.message}`,
    );
  }

  if (data !== trip.tripId) {
    throw new Error(
      'Trip save could not be confirmed.',
    );
  }

  // Retrieve road speed limits for simulated trips
  // during controlled development testing.
  if (
    ENABLE_SIMULATED_ROUTE_LOOKUP &&
    trip.recordingStatus !== 'incomplete' &&
    trip.samples.length >= 2
  ) {
    enrichSavedTripSpeedLimits(trip).catch(
      lookupError => {
        console.warn(
          '[US09] Speed limit enrichment failed:',
          lookupError,
        );
      },
    );
  }
}
