/**
 * File Name: TripStatisticsService.ts
 * Project: Mobile Driver Analytics System
 * Description: Calculates statistics from recorded GPS samples.
 * User Story: US07 / AB#45
 */

import type { LocationSample } from './TripLocationTracker';

export interface TripStatistics {
  averageSpeedKmh: number | null;
  maximumSpeedKmh: number | null;
  distanceKm: number;
  durationSeconds: number;
  totalSamples: number;
}

function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

function calculateDistance(
  first: LocationSample,
  second: LocationSample,
): number {
  const earthRadiusKm = 6371;

  const latitudeDifference = toRadians(
    second.latitude - first.latitude,
  );

  const longitudeDifference = toRadians(
    second.longitude - first.longitude,
  );

  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;

  const safeA = Math.max(0, Math.min(1, a));

  const c =
    2 * Math.atan2(
      Math.sqrt(safeA),
      Math.sqrt(1 - safeA),
    );

  return earthRadiusKm * c;
}

export function calculateTripStatistics(
  samples: LocationSample[],
): TripStatistics {
  const validSamples = samples
    .filter(
      sample =>
        Number.isFinite(sample.latitude) &&
        Number.isFinite(sample.longitude) &&
        Number.isFinite(sample.timestamp) &&
        Math.abs(sample.latitude) <= 90 &&
        Math.abs(sample.longitude) <= 180,
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  if (validSamples.length === 0) {
    return {
      averageSpeedKmh: null,
      maximumSpeedKmh: null,
      distanceKm: 0,
      durationSeconds: 0,
      totalSamples: 0,
    };
  }

  let distanceKm = 0;
  let totalSpeed = 0;
  let speedCount = 0;
  let maximumSpeedKmh: number | null = null;

  for (let i = 0; i < validSamples.length; i++) {
    const sample = validSamples[i];

    if (
      sample.speedMetersPerSecond !== null &&
      Number.isFinite(sample.speedMetersPerSecond) &&
      sample.speedMetersPerSecond >= 0
    ) {
      const speedKmh =
        sample.speedMetersPerSecond * 3.6;

      totalSpeed += speedKmh;
      speedCount++;

      maximumSpeedKmh =
        maximumSpeedKmh === null
          ? speedKmh
          : Math.max(maximumSpeedKmh, speedKmh);
    }

    if (i > 0) {
      distanceKm += calculateDistance(
        validSamples[i - 1],
        sample,
      );
    }
  }

  const firstSample = validSamples[0];

  const lastSample =
    validSamples[validSamples.length - 1];

  const durationSeconds =
    (lastSample.timestamp - firstSample.timestamp) /
    1000;

  return {
    averageSpeedKmh:
      speedCount > 0 ? totalSpeed / speedCount : null,
    maximumSpeedKmh,
    distanceKm,
    durationSeconds,
    totalSamples: validSamples.length,
  };
}