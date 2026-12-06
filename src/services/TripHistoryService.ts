/**
 * File Name: TripHistoryService.ts
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * Description: Retrieves authenticated driver trip history
 * and recorded GPS samples from Supabase.
 * User Story: US07 / AB#44 / AB#45
 */

import { supabase } from '../supabase';
import type { DrivingSample } from './TripRecordingManager';

export interface TripHistoryItem {
  id: string;
  startedAt: string;
  endedAt: string | null;
  distanceKm: number | null;
  durationSeconds?: number | null;
  recordingStatus?: string;
}

interface TripDatabaseRow {
  id: string;
  start_time: string;
  end_time: string | null;
  distance_km: number | null;
  duration_seconds: number | null;
  recording_status: string;
}

interface TripSampleDatabaseRow {
  recorded_at: string;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  acceleration_mps2: number | null;
  accuracy_m: number | null;
}

/**
 * Retrieves the currently authenticated user's ID.
 */
async function getAuthenticatedDriverId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new Error('You must be signed in to view trips.');
  }

  return data.user.id;
}

/**
 * Retrieves the authenticated driver's saved trips,
 * ordered from newest to oldest.
 */
export async function getTripHistory(): Promise<TripHistoryItem[]> {
  const driverId = await getAuthenticatedDriverId();

  const { data, error } = await supabase
    .from('trips')
    .select(
      'id, start_time, end_time, distance_km, duration_seconds, recording_status',
    )
    .eq('driver_id', driverId)
    .order('start_time', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    throw new Error(
      `Unable to retrieve trip history: ${error.message}`,
    );
  }

  const rows = (data ?? []) as TripDatabaseRow[];

  return rows.map(trip => ({
    id: trip.id,
    startedAt: trip.start_time,
    endedAt: trip.end_time,
    distanceKm: trip.distance_km,
    durationSeconds: trip.duration_seconds,
    recordingStatus: trip.recording_status,
  }));
}

/**
 * Retrieves GPS samples for a trip owned by
 * the authenticated driver.
 */
export async function getTripSamples(
  tripId: string,
): Promise<DrivingSample[]> {
  const driverId = await getAuthenticatedDriverId();

  if (!tripId.trim()) {
    throw new Error('A valid trip ID is required.');
  }

  // Verify trip ownership before retrieving samples.
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id')
    .eq('id', tripId)
    .eq('driver_id', driverId)
    .maybeSingle();

  if (tripError) {
    throw new Error(
      `Unable to verify trip: ${tripError.message}`,
    );
  }

  if (!trip) {
    throw new Error('Trip not found or access denied.');
  }

  const samples: DrivingSample[] = [];
  const pageSize = 500;
  let offset = 0;

  // Retrieve samples in pages to avoid truncating
  // longer recorded trips.
  while (true) {
    const { data, error } = await supabase
      .from('trip_samples')
      .select(
        'recorded_at, latitude, longitude, speed_kmh, acceleration_mps2, accuracy_m',
      )
      .eq('trip_id', tripId)
      .order('sequence_no', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(
        `Unable to retrieve trip samples: ${error.message}`,
      );
    }

    const rows = (data ?? []) as TripSampleDatabaseRow[];

    if (rows.length === 0) {
      break;
    }

    for (const sample of rows) {
      const timestamp = new Date(
        sample.recorded_at,
      ).getTime();

      // Ignore unavailable or invalid GPS coordinates.
      if (
        sample.latitude === null ||
        sample.longitude === null ||
        !Number.isFinite(sample.latitude) ||
        !Number.isFinite(sample.longitude) ||
        Math.abs(sample.latitude) > 90 ||
        Math.abs(sample.longitude) > 180 ||
        !Number.isFinite(timestamp)
      ) {
        continue;
      }

      samples.push({
        timestamp,
        latitude: sample.latitude,
        longitude: sample.longitude,

        // Convert kilometres per hour to metres per second.
        speedMetersPerSecond:
          sample.speed_kmh !== null &&
          Number.isFinite(sample.speed_kmh) &&
          sample.speed_kmh >= 0
            ? sample.speed_kmh / 3.6
            : null,

        accelerationMetersPerSecondSquared:
          sample.acceleration_mps2,

        // Infinity represents unknown GPS accuracy.
        accuracyMeters:
          sample.accuracy_m ?? Number.POSITIVE_INFINITY,
      });
    }

    offset += rows.length;
  }

  return samples;
}

/**
 * Formats trip duration for display.
 */
export function formatTripDuration(
  startedAt: string,
  endedAt: string | null,
): string {
  if (!endedAt) {
    return 'Incomplete';
  }

  const duration =
    new Date(endedAt).getTime() -
    new Date(startedAt).getTime();

  if (!Number.isFinite(duration) || duration < 0) {
    return 'Unavailable';
  }

  const minutes = Math.floor(duration / 60000);
  const hours = Math.floor(minutes / 60);

  return `${hours}h ${minutes % 60}m`;
}

/**
 * Formats trip distance using kilometres.
 */
export function formatTripDistance(
  distanceKm: number | null,
): string {
  return distanceKm === null ||
    !Number.isFinite(distanceKm) ||
    distanceKm < 0
    ? 'Unavailable'
    : `${distanceKm.toFixed(2)} km`;
}