
import { supabase } from '../supabase';
import {
  EventDetectionService,
  type EventDetectionSample,
} from './EventDetectionService';

export type ProcessResult =
  | { status: 'no_samples' }
  | { status: 'insufficient_data' }
  | { status: 'no_events' }
  | { status: 'processed'; eventCount: number };

interface SampleRow {
  sequence_no: number;
  recorded_at: string;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  accuracy_m: number | null;
  acceleration_mps2: number | null;
  road_speed_limit_kmh: number | null;
  speed_limit_source: string | null;
}

const detector = new EventDetectionService();
const PAGE_SIZE = 500;

export async function processTripEvents(
  tripId: string,
): Promise<ProcessResult> {
  if (!tripId.trim()) {
    throw new Error('A valid trip ID is required.');
  }

  const { data: userData, error: userError } =
    await supabase.auth.getUser();

  if (userError || !userData.user) {
    throw new Error('Please log in again.');
  }

  const { data: trip, error: tripError } =
    await supabase
      .from('trips')
      .select('id')
      .eq('id', tripId)
      .eq('driver_id', userData.user.id)
      .maybeSingle();

  if (tripError || !trip) {
    throw new Error('Could not find your trip.');
  }

  const rows: SampleRow[] = [];
  let offset = 0;

  // Retrieve all saved GPS measurements.
  while (true) {
    const { data, error } = await supabase
      .from('trip_samples')
      .select('sequence_no, recorded_at, latitude, longitude, speed_kmh, accuracy_m, acceleration_mps2, road_speed_limit_kmh, speed_limit_source')
      .eq('trip_id', tripId)
      .order('sequence_no', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      throw new Error(
        `Could not load GPS samples: ${error.message}`,
      );
    }

    const batch = (data ?? []) as SampleRow[];

    rows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }

    offset += batch.length;
  }

  if (rows.length === 0) {
    return { status: 'no_samples' };
  }

  if (rows.length < 2) {
    return { status: 'insufficient_data' };
  }

  // Convert database records to detection samples.
  const samples: EventDetectionSample[] = rows
    .filter(row => {
      const timestamp =
        new Date(row.recorded_at).getTime();

      return (
        row.latitude !== null &&
        row.longitude !== null &&
        Number.isFinite(row.latitude) &&
        Number.isFinite(row.longitude) &&
        Math.abs(row.latitude) <= 90 &&
        Math.abs(row.longitude) <= 180 &&
        Number.isFinite(timestamp)
      );
    })
    .map(row => ({
      sequenceNo: row.sequence_no,
      timestamp: new Date(row.recorded_at).getTime(),
      latitude: row.latitude as number,
      longitude: row.longitude as number,
      speedMetersPerSecond:
        row.speed_kmh === null
          ? null
          : row.speed_kmh / 3.6,
      accuracyMeters:
        row.accuracy_m ?? Number.POSITIVE_INFINITY,
      accelerationMetersPerSecondSquared:
        row.acceleration_mps2,
      roadSpeedLimitKmh:
        row.road_speed_limit_kmh,
      speedLimitSource:
        row.speed_limit_source,
    }));

  if (samples.length < 2) {
    return { status: 'insufficient_data' };
  }

  const events = detector.detectEvents(samples);

  if (events.length === 0) {
    return { status: 'no_events' };
  }

  // Save events without duplicating existing records.
  const { error: saveError } = await supabase
    .from('trip_events')
    .upsert(
      events.map(event => ({
        trip_id: tripId,
        sample_sequence_no: event.sequenceNo,
        event_type: event.eventType,
        occurred_at:
          new Date(event.timestamp).toISOString(),
        latitude: event.latitude,
        longitude: event.longitude,
        measured_value: event.measuredValue,
        unit: event.unit,
        threshold: event.threshold,
      })),
      {
        onConflict:
          'trip_id,sample_sequence_no,event_type',
        ignoreDuplicates: true,
      },
    );

  if (saveError) {
    throw new Error(
      `Could not save driving events: ${saveError.message}`,
    );
  }

  return {
    status: 'processed',
    eventCount: events.length,
  };
}
