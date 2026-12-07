/**
 * File Name: EventDetectionService.test.ts
 * Project: Mobile Driver Analytics System
 * User Story: US08
 */

import {
  EventDetectionService,
  type EventDetectionSample,
} from '../src/services/EventDetectionService';

describe('EventDetectionService', () => {
  const service = new EventDetectionService();

  const createSample = (
    overrides: Partial<EventDetectionSample> = {},
  ): EventDetectionSample => ({
    sequenceNo: 0,
    timestamp: 1000,
    latitude: 43.5,
    longitude: -80.2,
    speedMetersPerSecond: 20,
    accuracyMeters: 5,
    accelerationMetersPerSecondSquared: 0,
    roadSpeedLimitKmh: null,
    speedLimitSource: null,
    ...overrides,
  });

  test('detects speeding when more than 10 km/h above the speed limit', () => {
    const sample = createSample({
      speedMetersPerSecond: 31 / 3.6,
      roadSpeedLimitKmh: 20,
      speedLimitSource: 'OSM',
    });

    const events = service.detectEvents([sample]);

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('speeding');
  });

  test('does not detect speeding at exactly 10 km/h above the limit', () => {
    const sample = createSample({
      speedMetersPerSecond: 30 / 3.6,
      roadSpeedLimitKmh: 20,
      speedLimitSource: 'OSM',
    });

    const events = service.detectEvents([sample]);

    expect(events).toHaveLength(0);
  });

  test('detects harsh braking at -3.0 m/s²', () => {
    const sample = createSample({
      accelerationMetersPerSecondSquared: -3.0,
    });

    const events = service.detectEvents([sample]);

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe(
      'harsh_braking',
    );
  });

  test('detects rapid acceleration at +3.0 m/s²', () => {
    const sample = createSample({
      accelerationMetersPerSecondSquared: 3.0,
    });

    const events = service.detectEvents([sample]);

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe(
      'rapid_acceleration',
    );
  });

  test('does not detect speeding when speed limit is missing', () => {
    const sample = createSample({
      speedMetersPerSecond: 40,
      roadSpeedLimitKmh: null,
      speedLimitSource: null,
    });

    const events = service.detectEvents([sample]);

    expect(
      events.some(
        event => event.eventType === 'speeding',
      ),
    ).toBe(false);
  });

  test('does not detect speeding without a speed limit source', () => {
    const sample = createSample({
      speedMetersPerSecond: 40,
      roadSpeedLimitKmh: 20,
      speedLimitSource: null,
    });

    expect(
      service.detectEvents([sample]),
    ).toHaveLength(0);
  });

  test('does not detect harsh braking below the threshold', () => {
    const sample = createSample({
      accelerationMetersPerSecondSquared: -2.9,
    });

    expect(
      service.detectEvents([sample]),
    ).toHaveLength(0);
  });

  test('does not detect rapid acceleration below the threshold', () => {
    const sample = createSample({
      accelerationMetersPerSecondSquared: 2.9,
    });

    expect(
      service.detectEvents([sample]),
    ).toHaveLength(0);
  });

  test('handles empty measurements', () => {
    expect(service.detectEvents([])).toEqual([]);
  });

  test('returns events in chronological order', () => {
    const samples = [
      createSample({
        sequenceNo: 1,
        timestamp: 3000,
        accelerationMetersPerSecondSquared: 3.5,
      }),
      createSample({
        sequenceNo: 0,
        timestamp: 1000,
        accelerationMetersPerSecondSquared: -3.5,
      }),
    ];

    const events = service.detectEvents(samples);

    expect(events).toHaveLength(2);
    expect(events[0].timestamp).toBe(1000);
    expect(events[1].timestamp).toBe(3000);
  });
});