import { supabase } from '../supabase';

import type {
  DrivingSample,
} from './TripRecordingManager';

import {
  enrichSavedTripSpeedLimits,
} from './SpeedLimitLookupService';

export type SavedRecordingStatus =
  | 'stopped'
  | 'incomplete';

// Enable only for controlled academic testing
// using simulated GPS routes.
const ENABLE_SPEED_LIMIT_LOOKUP = false;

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
      p_distance_km: trip.distanceKm,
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

  // Enrich completed trips after successful saving.
  // Lookup failures must not interrupt trip persistence.
  if (
    ENABLE_SPEED_LIMIT_LOOKUP &&
    trip.recordingStatus !== 'incomplete' &&
    trip.samples.length >= 2
  ) {
    enrichSavedTripSpeedLimits(trip).catch(lookupError => {
      console.warn(
        '[US09] Speed limit enrichment failed:',
        lookupError,
      );
    });
  }
}