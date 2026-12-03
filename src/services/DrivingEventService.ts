
import { supabase } from '../supabase';
import { EventDetectionService } from './EventDetectionService';
import type { DrivingSample } from './TripRecordingManager';

export type ProcessResult =
  | { status: 'no_samples' }
  | { status: 'insufficient_data' }
  | { status: 'no_events' }
  | { status: 'processed'; eventCount: number };

const detector = new EventDetectionService();

export async function processTripEvents(
  tripId: string,
): Promise<ProcessResult> {
  // 1. Load the trip and verify that it exists.
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id')
    .eq('id', tripId)
    .single();

  if (tripError || !trip) {
    throw new Error('Could not load this trip.');
  }

  // 2. Load the saved measurements.
  const { data: rows, error: samplesError } = await supabase
    .from('trip_samples')
    .select('*')
    .eq('trip_id', tripId)
    .order('sequence_no', { ascending: true });

  if (samplesError) {
    throw new Error(`Could not load trip data: ${samplesError.message}`);
  }

  if (!rows || rows.length === 0) {
    return { status: 'no_samples' };
  }

  // At least two measurements are required.
  if (rows.length < 2) {
    return { status: 'insufficient_data' };
  }

  // 3. Convert database rows into the detector's sample format.
  const samples: DrivingSample[] = rows.map(r => ({
    sequenceNo: r.sequence_no,
    timestamp: new Date(r.recorded_at).getTime(),
    latitude: r.latitude,
    longitude: r.longitude,
    speedMetersPerSecond:
      r.speed_kmh === null ? null : r.speed_kmh / 3.6,
    accuracyMeters: r.accuracy_m,
    accelerationMetersPerSecondSquared: r.acceleration_mps2,
    roadSpeedLimitKmh: r.road_speed_limit_kmh,
    speedLimitSource: r.speed_limit_source,
  }));

  // 4. Detect driving events.
  const events = detector.detectEvents(samples);

  // 5. Return when no events are detected.
  if (events.length === 0) {
    return { status: 'no_events' };
  }

  // 6. Save detected events.
  // The unique constraint prevents duplicate events when
  // the same trip is processed more than once.
  const { error: saveError } = await supabase
    .from('trip_events')
    .upsert(
      events.map(event => ({
        trip_id: tripId,
        sample_sequence_no: event.sequenceNo,
        event_type: event.eventType,
        occurred_at: new Date(event.timestamp).toISOString(),
        latitude: event.latitude,
        longitude: event.longitude,
        measured_value: event.measuredValue,
        unit: event.unit,
        threshold: event.threshold,
      })),
      {
        onConflict: 'trip_id,sample_sequence_no,event_type',
        ignoreDuplicates: true,
      },
    );

  if (saveError) {
    throw new Error(`Could not save events: ${saveError.message}`);
  }

  return {
    status: 'processed',
    eventCount: events.length,
  };
}
