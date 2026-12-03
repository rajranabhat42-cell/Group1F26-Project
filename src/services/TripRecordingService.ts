import { supabase } from '../supabase';
import { requestLocationPermission } from './locationPermission';
import {
  EventDetectionService,
  type DetectedDrivingEvent,
} from './EventDetectionService';

import {
  TripLocationTracker,
  type LocationSample,
  type LocationTrackingError,
} from './TripLocationTracker';
import {
  TripRecordingManager,
  type DrivingSample,
  type RecordingStatus,
  type TripSession,
} from './TripRecordingManager';

export class TripRecordingService {
  private readonly manager = new TripRecordingManager();
  private readonly tracker = new TripLocationTracker();
  private readonly eventDetector = new EventDetectionService();
  private starting = false;

  async startTrip(
    driverId: string,
    onError: (error: LocationTrackingError) => void,
  ): Promise<void> {
    if (this.starting || this.manager.getStatus() !== 'idle') {
      throw new Error('A trip is already active or awaiting processing.');
    }

    this.starting = true;
    const { data: trip, error } = await supabase
  .from('trips')
  .insert({
    driver_id: driverId,
    start_time: new Date().toISOString(),
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    recording_status: 'recording',
    analysis_status: 'pending',
  })
  .select('id')
  .single();

if (error || !trip) {
  throw new Error(error?.message ?? 'Failed to create trip.');
}

    try {
      const permission = await requestLocationPermission();

      if (permission !== 'granted') {
        throw new Error(
          `Precise location permission is required. Status: ${permission}`,
        );
      }
      
      const pendingSamples: LocationSample[] = [];
      let permissionLostDuringStartup = false;

      // Preserve location updates received during watcher initialization.
      this.tracker.start(
        sample => {
          if (this.manager.getStatus() === 'recording') {
            this.manager.recordSample(sample);
          } else if (this.starting) {
            pendingSamples.push(sample);
          }
        },

        error => {
          const status = this.manager.getStatus();

          if (status === 'stopped') {
            return;
          }

          if (error.code === 1 && status === 'idle' && this.starting) {
            permissionLostDuringStartup = true;
          }

          // Stop recording when location permission is lost.
          if (error.code === 1 && status === 'recording') {
            this.stopTrip();
            this.stopTrip().catch(e =>
            onError({ code: 0, message: `Failed to save trip: ${e.message}` }),
  );
          }

          // Notify the caller of the location error.
          onError(error);
        },
      );

      if (permissionLostDuringStartup) {
        this.tracker.stop();
        throw new Error('Location permission lost during trip startup.');
      }

      try {
        this.manager.startTrip(trip.id);

        // Add measurements received before the session became active.
        for (const sample of pendingSamples) {
          this.manager.recordSample(sample);
        }
      } catch (error) {
        this.tracker.stop();
        throw error;
      }

    } finally {
      this.starting = false;
    }
  }

    async stopTrip(): Promise<void> {
    if (this.manager.getStatus() !== 'recording') {
      throw new Error('No active trip to stop.');
    }

    this.manager.stopTrip();
    this.tracker.stop();

    const session = this.manager.getSession();
    const samples = this.manager.getSamples();

    if (!session) {
      throw new Error('Trip session could not be retrieved.');
    }

    // Save recorded GPS measurements to Supabase.
    if (samples.length > 0) {
      const { error } = await supabase
        .from('trip_samples')
        .insert(
          samples.map(sample => ({
            trip_id: session.tripId,
            sequence_no: sample.sequenceNo,
            recorded_at: new Date(sample.timestamp).toISOString(),
            latitude: sample.latitude,
            longitude: sample.longitude,
            speed_kmh:
              sample.speedMetersPerSecond === null
                ? null
                : sample.speedMetersPerSecond * 3.6,
            acceleration_mps2:
              sample.accelerationMetersPerSecondSquared,
            accuracy_m: sample.accuracyMeters,
            road_speed_limit_kmh: sample.roadSpeedLimitKmh,
            speed_limit_source: sample.speedLimitSource,
          })),
        );

      if (error) {
        throw new Error(
          `Failed to save trip measurements: ${error.message}`,
        );
      }
    }

    // Update the trip recording status in Supabase.
    const { error: updateError } = await supabase
      .from('trips')
      .update({
        end_time: new Date().toISOString(),
        recording_status: 'stopped',
      })
      .eq('id', session.tripId);

    if (updateError) {
      throw new Error(
        `Failed to update trip status: ${updateError.message}`,
      );
    }
  }

  getStatus(): RecordingStatus {
    return this.manager.getStatus();
  }

  getSession(): TripSession | null {
    return this.manager.getSession();
  }

  getSamples(): DrivingSample[] {
    return this.manager.getSamples();
  }

  getDetectedEvents(): DetectedDrivingEvent[] {
  return this.eventDetector.detectEvents(this.manager.getSamples());
}

  getElapsedTime(): number {
    return this.manager.getElapsedTime();
  }
}
