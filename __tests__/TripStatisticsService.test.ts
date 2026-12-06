/**
 * Project: Mobile Driver Analytics System
 * User Story: US07 / AB#46
 * Description: Unit tests for trip statistics.
 */

import {
  calculateTripStatistics,
} from '../src/services/TripStatisticsService';

import type {
  LocationSample,
} from '../src/services/TripLocationTracker';

function createSample(
  timestamp: number,
  latitude: number,
  longitude: number,
  speed: number | null,
): LocationSample {
  return {
    timestamp,
    latitude,
    longitude,
    speedMetersPerSecond: speed,
    accuracyMeters: 5,
  };
}

describe('TripStatisticsService', () => {
  test('handles an empty recording', () => {
    const result = calculateTripStatistics([]);

    expect(result.totalSamples).toBe(0);
    expect(result.distanceKm).toBe(0);
    expect(result.durationSeconds).toBe(0);
    expect(result.averageSpeedKmh).toBeNull();
    expect(result.maximumSpeedKmh).toBeNull();
  });

  test('converts speed to kilometres per hour', () => {
    const samples = [
      createSample(1000, 43, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.averageSpeedKmh).toBe(36);
    expect(result.maximumSpeedKmh).toBe(36);
  });

  test('calculates average recorded speed', () => {
    const samples = [
      createSample(1000, 43, -80, 10),
      createSample(2000, 43.001, -80, 20),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.averageSpeedKmh).toBe(54);
  });

  test('calculates maximum recorded speed', () => {
    const samples = [
      createSample(1000, 43, -80, 5),
      createSample(2000, 43.001, -80, 20),
      createSample(3000, 43.002, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.maximumSpeedKmh).toBe(72);
  });

  test('ignores missing speed measurements', () => {
    const samples = [
      createSample(1000, 43, -80, null),
      createSample(2000, 43.001, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.averageSpeedKmh).toBe(36);
  });

  test('ignores negative speed measurements', () => {
    const samples = [
      createSample(1000, 43, -80, -1),
      createSample(2000, 43.001, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.averageSpeedKmh).toBe(36);
    expect(result.maximumSpeedKmh).toBe(36);
  });

  test('calculates trip duration in seconds', () => {
    const samples = [
      createSample(1000, 43, -80, 10),
      createSample(61000, 43.001, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.durationSeconds).toBe(60);
  });

  test('calculates distance between GPS points', () => {
    const samples = [
      createSample(1000, 43, -80, 10),
      createSample(2000, 43.01, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.distanceKm).toBeCloseTo(1.112, 2);
  });

  test('handles stationary GPS coordinates', () => {
    const samples = [
      createSample(1000, 43, -80, 0),
      createSample(2000, 43, -80, 0),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.distanceKm).toBe(0);
    expect(result.averageSpeedKmh).toBe(0);
  });

  test('sorts samples by timestamp', () => {
    const samples = [
      createSample(5000, 43.002, -80, 10),
      createSample(1000, 43, -80, 10),
      createSample(3000, 43.001, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.durationSeconds).toBe(4);
    expect(result.totalSamples).toBe(3);
  });

  test('ignores invalid GPS coordinates', () => {
    const samples = [
      createSample(1000, 100, -80, 10),
      createSample(2000, 43, -80, 10),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.totalSamples).toBe(1);
  });

  test('handles recordings without valid speeds', () => {
    const samples = [
      createSample(1000, 43, -80, null),
      createSample(2000, 43.001, -80, null),
    ];

    const result = calculateTripStatistics(samples);

    expect(result.averageSpeedKmh).toBeNull();
    expect(result.maximumSpeedKmh).toBeNull();
  });
});