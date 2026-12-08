/**
 * File Name: TripComparisonService.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Fixture tests for shared trip comparison metrics, units,
 * rounding and unavailable values.
 * User Story: US10 / AB#55
 * Task: AB#61
 *
 * @format
 */

import {
  COMPARISON_METRICS,
  UNAVAILABLE,
  calculateTripMetrics,
  compareTrips,
  type ComparedTrip,
} from '../src/services/TripComparisonService';
import type { LocationSample } from '../src/services/TripLocationTracker';

function sample(
  timestamp: number,
  latitude: number,
  speedMetersPerSecond: number | null,
): LocationSample {
  return {
    timestamp,
    latitude,
    longitude: -80.49,
    speedMetersPerSecond,
    accuracyMeters: 5,
  };
}

// 10 m/s and 20 m/s: average 54.0 km/h, maximum 72.0 km/h.
const samples = [sample(0, 43.45, 10), sample(60000, 43.46, 20)];

function trip(
  id: string,
  overrides: Partial<ComparedTrip['trip']> = {},
  tripSamples: LocationSample[] = samples,
): ComparedTrip {
  return {
    trip: {
      id,
      startedAt: '2026-12-03T14:00:00Z',
      endedAt: '2026-12-03T14:30:00Z',
      distanceKm: 15.5,
      ...overrides,
    },
    samples: tripSamples,
  };
}

function rowValues(rows: ReturnType<typeof compareTrips>) {
  return Object.fromEntries(rows.map(row => [row.key, [row.first, row.second]]));
}

describe('TripComparisonService', () => {
  test('identical trips produce identical values in the same units', () => {
    const values = rowValues(compareTrips(trip('a'), trip('b')));

    expect(values).toEqual({
      distance: ['15.50 km', '15.50 km'],
      duration: ['0h 30m', '0h 30m'],
      averageSpeed: ['54.0 km/h', '54.0 km/h'],
      maximumSpeed: ['72.0 km/h', '72.0 km/h'],
      gpsSamples: ['2', '2'],
    });
  });

  test('every metric is listed once, in the same order for both trips', () => {
    const rows = compareTrips(trip('a'), trip('b'));

    expect(rows.map(row => row.key)).toEqual(
      COMPARISON_METRICS.map(metric => metric.key),
    );
  });

  test('both trips use the same rounding', () => {
    const values = rowValues(
      compareTrips(
        trip('a', { distanceKm: 3.456 }),
        trip('b', { distanceKm: 12 }),
      ),
    );

    expect(values.distance).toEqual(['3.46 km', '12.00 km']);
  });

  test('missing statistics show as unavailable instead of zero', () => {
    const values = rowValues(
      compareTrips(
        trip('a'),
        trip('b', { distanceKm: null, endedAt: null }, []),
      ),
    );

    expect(values.distance).toEqual(['15.50 km', UNAVAILABLE]);
    expect(values.duration).toEqual(['0h 30m', UNAVAILABLE]);
    expect(values.averageSpeed).toEqual(['54.0 km/h', UNAVAILABLE]);
    expect(values.maximumSpeed).toEqual(['72.0 km/h', UNAVAILABLE]);
    expect(values.gpsSamples).toEqual(['2', '0']);
  });

  test('speed is unavailable when no sample recorded a speed', () => {
    const metrics = calculateTripMetrics(trip('a').trip, [
      sample(0, 43.45, null),
      sample(1000, 43.46, null),
    ]);

    expect(metrics.averageSpeedKmh).toBeNull();
    expect(metrics.maximumSpeedKmh).toBeNull();
  });

  test('uses the GPS route distance when no distance was saved', () => {
    const metrics = calculateTripMetrics(
      trip('a', { distanceKm: null }).trip,
      samples,
    );

    expect(metrics.distanceKm).not.toBeNull();
    expect(metrics.distanceKm).toBeGreaterThan(1);
  });

  test('a negative duration is unavailable', () => {
    const metrics = calculateTripMetrics(
      trip('a', { endedAt: '2026-12-03T13:00:00Z' }).trip,
      samples,
    );

    expect(metrics.durationSeconds).toBeNull();
  });

  test('the same trip cannot be compared with itself', () => {
    expect(() => compareTrips(trip('a'), trip('a'))).toThrow(
      'Choose two different trips to compare.',
    );
  });
});
