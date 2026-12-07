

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

declare const crypto: {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
};

const generateTripId = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, byte =>
    byte.toString(16).padStart(2, '0'),
  );

  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-');
};

export class TripRecordingService {
  private manager = new TripRecordingManager();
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

    if (!driverId) {
      throw new Error('A valid driver ID is required to start a trip.');
    }

    this.starting = true;

    try {
      const permission = await requestLocationPermission();

      if (permission !== 'granted') {
        throw new Error(
          `Precise location permission is required. Status: ${permission}`,
        );
      }

      const tripId = generateTripId();

      const pendingSamples: LocationSample[] = [];
      let permissionLostDuringStartup = false;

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

          if (error.code === 1 && status === 'recording') {
            this.stopTrip().catch(saveError => {
              onError({
                code: 0,
                message: `Failed to stop trip: ${
                  saveError instanceof Error
                    ? saveError.message
                    : String(saveError)
                }`,
              });
            });
          }

          onError(error);
        },
      );

      if (permissionLostDuringStartup) {
        this.tracker.stop();
        throw new Error('Location permission lost during trip startup.');
      }

      try {
        this.manager.startTrip(tripId);

        for (const sample of pendingSamples) {
          this.manager.recordSample(sample);
        }
      } catch (error) {
        this.tracker.stop();
        throw error;
      }
    } catch (error) {
      this.tracker.stop();
      throw error;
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

    if (!this.manager.getSession()) {
      throw new Error('Trip session could not be retrieved.');
    }
  }

  resetTrip(): void {
    if (this.starting || this.manager.getStatus() === 'recording') {
      throw new Error('Cannot reset an active trip.');
    }

    this.tracker.stop();
    this.manager = new TripRecordingManager();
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
