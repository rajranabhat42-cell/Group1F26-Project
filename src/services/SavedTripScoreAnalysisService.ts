
import { supabase } from '../supabase';

import {
  EventDetectionService,
  type EventDetectionSample,
} from './EventDetectionService';

import type {
  TripEventAnalysis,
  CategoryAnalysisResult,
} from './TripScoreCalculator';

interface SavedSampleRow {
  sequence_no: number;
  recorded_at: string;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  acceleration_mps2: number | null;
  accuracy_m: number | null;
  road_speed_limit_kmh: number | null;
  speed_limit_source: string | null;
}

const PAGE_SIZE = 500;

const insufficient: CategoryAnalysisResult = {
  status: 'insufficientData',
};

function unavailableAnalysis(): TripEventAnalysis {
  return {
    speeding: insufficient,
    harshBraking: insufficient,
    rapidAcceleration: insufficient,
  };
}

function validNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

export async function loadSavedTripScoreAnalysis(
  tripId: string,
): Promise<TripEventAnalysis> {
  if (!tripId.trim()) {
    throw new Error('A valid trip ID is required.');
  }

  // Verify the signed-in user.
  const { data: userData, error: userError } =
    await supabase.auth.getUser();

  if (userError || !userData.user) {
    throw new Error('Please sign in to view trip scores.');
  }

  // Verify that this trip belongs to the driver.
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id, recording_status')
    .eq('id', tripId)
    .eq('driver_id', userData.user.id)
    .maybeSingle();

  if (tripError || !trip) {
    throw new Error('Trip not found or access denied.');
  }

  // Do not score incomplete recordings.
  if (trip.recording_status === 'incomplete') {
    return unavailableAnalysis();
  }

  // Read all GPS measurements using pagination.
  const rows: SavedSampleRow[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from('trip_samples')
      .select(
        'sequence_no, recorded_at, latitude, longitude, speed_kmh, acceleration_mps2, accuracy_m, road_speed_limit_kmh, speed_limit_source',
      )
      .eq('trip_id', tripId)
      .order('sequence_no', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      throw new Error('Could not load trip measurements.');
    }

    const batch = (data ?? []) as SavedSampleRow[];

    rows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }

    offset += batch.length;
  }

  if (rows.length < 2) {
    return unavailableAnalysis();
  }

  const samples: EventDetectionSample[] = [];

  for (const row of rows) {
    const timestamp = new Date(row.recorded_at).getTime();

    const latitude = validNumber(row.latitude);
    const longitude = validNumber(row.longitude);
    const sequenceNo = validNumber(row.sequence_no);

    if (
      !Number.isFinite(timestamp) ||
      latitude === null ||
      longitude === null ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180 ||
      sequenceNo === null ||
      !Number.isSafeInteger(sequenceNo)
    ) {
      // Do not assign a full score to incomplete GPS data.
      return unavailableAnalysis();
    }

    const speedKmh = validNumber(row.speed_kmh);

    samples.push({
      sequenceNo,
      timestamp,
      latitude,
      longitude,
      speedMetersPerSecond:
        speedKmh !== null && speedKmh >= 0
          ? speedKmh / 3.6
          : null,
      accelerationMetersPerSecondSquared:
        validNumber(row.acceleration_mps2),
      accuracyMeters:
        validNumber(row.accuracy_m) ??
        Number.POSITIVE_INFINITY,
      roadSpeedLimitKmh:
        validNumber(row.road_speed_limit_kmh),
      speedLimitSource: row.speed_limit_source,
    });
  }

  // Use the same detector as Driving Events.
  // This is read-only: no test or event data is saved.
  const detector = new EventDetectionService();
  const events = detector.detectEvents(samples);

  const countEvents = (
    eventType: 'speeding' | 'harsh_braking' | 'rapid_acceleration',
  ): number =>
    events.filter(event => event.eventType === eventType).length;

  // Speeding requires a valid speed and road limit
  // for every measurement.
  const speedingComplete = samples.every(
    sample =>
      sample.speedMetersPerSecond !== null &&
      Number.isFinite(sample.speedMetersPerSecond) &&
      sample.roadSpeedLimitKmh !== null &&
      sample.roadSpeedLimitKmh > 0 &&
      typeof sample.speedLimitSource === 'string' &&
      sample.speedLimitSource.trim().length > 0,
  );

  // The first GPS reading has no previous reading
  // from which acceleration can be calculated.
  const accelerationComplete = samples
    .slice(1)
    .every(
      sample =>
        sample.accelerationMetersPerSecondSquared !== null &&
        Number.isFinite(
          sample.accelerationMetersPerSecondSquared,
        ),
    );

  return {
    speeding: speedingComplete
      ? {
          status: 'completed',
          eventCount: countEvents('speeding'),
        }
      : insufficient,

    harshBraking: accelerationComplete
      ? {
          status: 'completed',
          eventCount: countEvents('harsh_braking'),
        }
      : insufficient,

    rapidAcceleration: accelerationComplete
      ? {
          status: 'completed',
          eventCount: countEvents('rapid_acceleration'),
        }
      : insufficient,
  };
}
