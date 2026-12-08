
import { supabase } from '../supabase';

import {
  EventDetectionService,
  type EventDetectionSample,
} from './EventDetectionService';

import {
  MIN_SPEEDING_COVERAGE_PERCENT,
  type TripEventAnalysis,
  type CategoryAnalysisResult,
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
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

export function hasUsableSpeedLimit(
  sample: EventDetectionSample,
): boolean {
  return (
    sample.speedMetersPerSecond !== null &&
    Number.isFinite(sample.speedMetersPerSecond) &&
    sample.speedMetersPerSecond >= 0 &&
    sample.roadSpeedLimitKmh !== null &&
    Number.isFinite(sample.roadSpeedLimitKmh) &&
    sample.roadSpeedLimitKmh > 0 &&
    typeof sample.speedLimitSource === 'string' &&
    sample.speedLimitSource.trim().length > 0
  );
}

export function analyzeSavedTripSamples(
  samples: EventDetectionSample[],
): TripEventAnalysis {
  if (samples.length < 2) {
    return unavailableAnalysis();
  }

  const detector = new EventDetectionService();

  const events = detector.detectEvents(samples);

  const countEvents = (
    eventType:
      | 'speeding'
      | 'harsh_braking'
      | 'rapid_acceleration',
  ): number =>
    events.filter(
      event => event.eventType === eventType,
    ).length;

  const totalSamples = samples.length;

  const matchedSamples = samples.filter(
    hasUsableSpeedLimit,
  ).length;

  const coveragePercent =
    (matchedSamples / totalSamples) * 100;

  const vehicleSpeedComplete = samples.every(
    sample =>
      sample.speedMetersPerSecond !== null &&
      Number.isFinite(sample.speedMetersPerSecond) &&
      sample.speedMetersPerSecond >= 0,
  );

  const accelerationComplete = samples
    .slice(1)
    .every(
      sample =>
        sample.accelerationMetersPerSecondSquared !== null &&
        Number.isFinite(
          sample.accelerationMetersPerSecondSquared,
        ),
    );

  let speeding: CategoryAnalysisResult = insufficient;

  if (vehicleSpeedComplete) {
    if (matchedSamples === totalSamples) {
      speeding = {
        status: 'completed',
        eventCount: countEvents('speeding'),
      };
    } else if (
      coveragePercent >= MIN_SPEEDING_COVERAGE_PERCENT
    ) {
      speeding = {
        status: 'partial',
        eventCount: countEvents('speeding'),
        matchedSamples,
        totalSamples,
      };
    }
  }

  return {
    speeding,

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

export async function loadSavedTripScoreAnalysis(
  tripId: string,
): Promise<TripEventAnalysis> {
  if (!tripId.trim()) {
    throw new Error('A valid trip ID is required.');
  }

  const { data: userData, error: userError } =
    await supabase.auth.getUser();

  if (userError || !userData.user) {
    throw new Error(
      'Please sign in to view trip scores.',
    );
  }

  // Verify that this trip belongs to the driver.
  const { data: trip, error: tripError } =
    await supabase
      .from('trips')
      .select('id, recording_status')
      .eq('id', tripId)
      .eq('driver_id', userData.user.id)
      .maybeSingle();

  if (tripError || !trip) {
    throw new Error(
      'Trip not found or access denied.',
    );
  }

  // Never score interrupted recordings.
  if (trip.recording_status === 'incomplete') {
    return unavailableAnalysis();
  }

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
      throw new Error(
        'Could not load trip measurements.',
      );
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
    const timestamp =
      new Date(row.recorded_at).getTime();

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

      speedLimitSource:
        row.speed_limit_source,
    });
  }

  return analyzeSavedTripSamples(samples);
}
