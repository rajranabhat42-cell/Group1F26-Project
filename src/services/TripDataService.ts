/**
 * File Name: TripDataService.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Loads the signed-in driver's saved trips, GPS samples and
 * score input from Supabase for trip details, scoring and comparison.
 * User Story: US09 / AB#51, US10 / AB#55
 * Task: AB#53, AB#59
 *
 * @format
 */

import { supabase } from '../supabase';
import type { TripHistoryItem } from './TripHistoryService';
import type { LocationSample } from './TripLocationTracker';
import type { TripEventAnalysis } from './TripScoreCalculator';

// Thrown when the trip does not exist or belongs to another driver.
export class TripAccessError extends Error {
  constructor(message = 'This trip is not available.') {
    super(message);
    this.name = 'TripAccessError';
  }
}

export interface SavedTripRow {
  id: string;
  start_time: string;
  end_time: string | null;
  distance_km: number | string | null;
}

export interface SavedSampleRow {
  recorded_at: string;
  latitude: number | string;
  longitude: number | string;
  speed_kmh: number | string | null;
  accuracy_m: number | string | null;
  road_speed_limit_kmh: number | string | null;
  speed_limit_source: string | null;
}

export interface OwnedTrip {
  trip: TripHistoryItem;
  samples: LocationSample[];
}

const TRIP_COLUMNS = 'id, start_time, end_time, distance_km';
const SAMPLE_COLUMNS =
  'recorded_at, latitude, longitude, speed_kmh, accuracy_m, road_speed_limit_kmh, speed_limit_source';

// Supabase returns numeric columns as strings.
function toNumberOrNull(value: unknown): number | null {
  const number = typeof value === 'string' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number)
    ? number
    : null;
}

export function toTripHistoryItem(row: SavedTripRow): TripHistoryItem {
  return {
    id: row.id,
    startedAt: row.start_time,
    endedAt: row.end_time,
    distanceKm: toNumberOrNull(row.distance_km),
  };
}

export function toLocationSample(row: SavedSampleRow): LocationSample {
  const speedKmh = toNumberOrNull(row.speed_kmh);

  return {
    timestamp: new Date(row.recorded_at).getTime(),
    latitude: toNumberOrNull(row.latitude) ?? Number.NaN,
    longitude: toNumberOrNull(row.longitude) ?? Number.NaN,
    speedMetersPerSecond: speedKmh === null ? null : speedKmh / 3.6,
    // NaN marks an unknown accuracy instead of claiming 0 metres.
    accuracyMeters: toNumberOrNull(row.accuracy_m) ?? Number.NaN,
  };
}

/*
 * Builds the score input from what is saved today.
 *
 * Per-category event results are not stored yet (US08), so harsh braking
 * and rapid acceleration stay missing. Speeding is insufficientData when
 * any sample has no speed limit, so a missing limit never counts as zero
 * speeding events. Fewer than two samples cannot be judged at all.
 */
export function buildSavedTripAnalysis(
  rows: Pick<SavedSampleRow, 'road_speed_limit_kmh' | 'speed_limit_source'>[],
): TripEventAnalysis {
  if (rows.length < 2) {
    return {
      speeding: { status: 'insufficientData' },
      harshBraking: { status: 'insufficientData' },
      rapidAcceleration: { status: 'insufficientData' },
    };
  }

  const isMissingSpeedLimit = rows.some(row => {
    const limit = toNumberOrNull(row.road_speed_limit_kmh);
    const source = row.speed_limit_source?.trim() ?? '';

    return limit === null || limit <= 0 || source.length === 0;
  });

  return isMissingSpeedLimit
    ? { speeding: { status: 'insufficientData' } }
    : {};
}

async function getSignedInDriverId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new TripAccessError('Sign in to view your trips.');
  }

  return data.user.id;
}

export async function loadOwnTrips(): Promise<TripHistoryItem[]> {
  const driverId = await getSignedInDriverId();

  const { data, error } = await supabase
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('driver_id', driverId)
    .order('start_time', { ascending: false });

  if (error) {
    throw new Error('Could not load your trips.');
  }

  return ((data ?? []) as SavedTripRow[]).map(toTripHistoryItem);
}

/*
 * RLS already hides other drivers' trips. The driver filter keeps the
 * intent explicit, and no row means the trip is treated as inaccessible.
 */
async function loadOwnTripRow(tripId: string): Promise<SavedTripRow> {
  const driverId = await getSignedInDriverId();

  const { data, error } = await supabase
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('id', tripId)
    .eq('driver_id', driverId)
    .maybeSingle();

  if (error) {
    throw new Error('Could not load this trip.');
  }

  if (!data) {
    throw new TripAccessError();
  }

  return data as SavedTripRow;
}

async function loadSampleRows(tripId: string): Promise<SavedSampleRow[]> {
  const { data, error } = await supabase
    .from('trip_samples')
    .select(SAMPLE_COLUMNS)
    .eq('trip_id', tripId)
    .order('sequence_no', { ascending: true });

  if (error) {
    throw new Error('Could not load the trip measurements.');
  }

  return (data ?? []) as SavedSampleRow[];
}

export async function loadOwnTrip(tripId: string): Promise<OwnedTrip> {
  const row = await loadOwnTripRow(tripId);
  const samples = await loadSampleRows(tripId);

  return {
    trip: toTripHistoryItem(row),
    samples: samples.map(toLocationSample),
  };
}

export async function loadOwnTripSamples(
  tripId: string,
): Promise<LocationSample[]> {
  const { samples } = await loadOwnTrip(tripId);
  return samples;
}

export async function loadTripScoreAnalysis(
  tripId: string,
): Promise<TripEventAnalysis> {
  await loadOwnTripRow(tripId);
  return buildSavedTripAnalysis(await loadSampleRows(tripId));
}
