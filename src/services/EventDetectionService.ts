
import type { DrivingSample } from './TripRecordingManager';

export type DrivingEventType =
  | 'speeding'
  | 'harsh_braking'
  | 'rapid_acceleration';

export interface EventDetectionSample extends DrivingSample {
  sequenceNo: number;
  roadSpeedLimitKmh: number | null;
  speedLimitSource: string | null;
}

export interface DetectedDrivingEvent {
  eventType: DrivingEventType;
  timestamp: number;
  latitude: number;
  longitude: number;
  measuredValue: number;
  unit: string;
  threshold: number;
  sequenceNo: number;
  speedLimitKmh: number | null;
}

export class EventDetectionService {
  private readonly SPEEDING_THRESHOLD_KMH = 10;
  private readonly HARSH_BRAKING_THRESHOLD = -3.0;
  private readonly RAPID_ACCELERATION_THRESHOLD = 3.0;

  detectEvents(
    samples: EventDetectionSample[],
  ): DetectedDrivingEvent[] {
    const events: DetectedDrivingEvent[] = [];

    for (const sample of samples) {
      const speed = sample.speedMetersPerSecond;
      const speedLimit = sample.roadSpeedLimitKmh;

      // Detect speeding only when valid speed-limit data exists.
      if (
        speed !== null &&
        Number.isFinite(speed) &&
        speed >= 0 &&
        speedLimit !== null &&
        Number.isFinite(speedLimit) &&
        speedLimit > 0 &&
        typeof sample.speedLimitSource === 'string' &&
        sample.speedLimitSource.trim().length > 0
      ) {
        const speedKmh = speed * 3.6;

        if (
          speedKmh >
          speedLimit + this.SPEEDING_THRESHOLD_KMH
        ) {
          events.push({
            eventType: 'speeding',
            timestamp: sample.timestamp,
            latitude: sample.latitude,
            longitude: sample.longitude,
            measuredValue: speedKmh,
            unit: 'km/h',
            threshold:
              speedLimit + this.SPEEDING_THRESHOLD_KMH,
            sequenceNo: sample.sequenceNo,
            speedLimitKmh: speedLimit,
          });
        }
      }

      const acceleration =
        sample.accelerationMetersPerSecondSquared;

      if (
        acceleration === null ||
        !Number.isFinite(acceleration)
      ) {
        continue;
      }

      // Harsh braking.
      if (
        acceleration <= this.HARSH_BRAKING_THRESHOLD
      ) {
        events.push({
          eventType: 'harsh_braking',
          timestamp: sample.timestamp,
          latitude: sample.latitude,
          longitude: sample.longitude,
          measuredValue: acceleration,
          unit: 'm/s²',
          threshold: this.HARSH_BRAKING_THRESHOLD,
          sequenceNo: sample.sequenceNo,
          speedLimitKmh: null,
        });
      }

      // Rapid acceleration.
      if (
        acceleration >= this.RAPID_ACCELERATION_THRESHOLD
      ) {
        events.push({
          eventType: 'rapid_acceleration',
          timestamp: sample.timestamp,
          latitude: sample.latitude,
          longitude: sample.longitude,
          measuredValue: acceleration,
          unit: 'm/s²',
          threshold: this.RAPID_ACCELERATION_THRESHOLD,
          sequenceNo: sample.sequenceNo,
          speedLimitKmh: null,
        });
      }
    }

    return events.sort(
      (a, b) => a.timestamp - b.timestamp,
    );
  }
}
