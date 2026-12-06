/**
 * File Name: TripComparisonService.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Calculates the same statistics for two saved trips with
 * shared units and rounding so they can be compared side by side.
 * User Story: US10 / AB#55
 * Task: AB#59
 *
 * @format
 */

import type { TripHistoryItem } from './TripHistoryService';
import type { LocationSample } from './TripLocationTracker';
import { calculateTripStatistics } from './TripStatisticsService';

export const UNAVAILABLE = 'Unavailable';

export type ComparisonMetricKey =
  | 'distance'
  | 'duration'
  | 'averageSpeed'
  | 'maximumSpeed'
  | 'gpsSamples';

export interface TripMetricValues {
  distanceKm: number | null;
  durationSeconds: number | null;
  averageSpeedKmh: number | null;
  maximumSpeedKmh: number | null;
  gpsSamples: number;
}

export interface ComparisonRow {
  key: ComparisonMetricKey;
  label: string;
  first: string;
  second: string;
}

export interface ComparedTrip {
  trip: TripHistoryItem;
  samples: LocationSample[];
}

interface MetricDefinition {
  key: ComparisonMetricKey;
  label: string;
  value: (metrics: TripMetricValues) => number | null;
  format: (value: number) => string;
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// One definition per metric, so both trips always use the same unit and rounding.
export const COMPARISON_METRICS: readonly MetricDefinition[] = [
  {
    key: 'distance',
    label: 'Distance',
    value: metrics => metrics.distanceKm,
    format: value => `${value.toFixed(2)} km`,
  },
  {
    key: 'duration',
    label: 'Duration',
    value: metrics => metrics.durationSeconds,
    format: formatDuration,
  },
  {
    key: 'averageSpeed',
    label: 'Average Recorded Speed',
    value: metrics => metrics.averageSpeedKmh,
    format: value => `${value.toFixed(1)} km/h`,
  },
  {
    key: 'maximumSpeed',
    label: 'Maximum Speed',
    value: metrics => metrics.maximumSpeedKmh,
    format: value => `${value.toFixed(1)} km/h`,
  },
  {
    key: 'gpsSamples',
    label: 'GPS Samples Recorded',
    value: metrics => metrics.gpsSamples,
    format: value => `${value}`,
  },
];

function getDurationSeconds(trip: TripHistoryItem): number | null {
  if (!trip.endedAt) {
    return null;
  }

  const milliseconds =
    new Date(trip.endedAt).getTime() - new Date(trip.startedAt).getTime();

  return Number.isFinite(milliseconds) && milliseconds >= 0
    ? milliseconds / 1000
    : null;
}

/*
 * Uses the same rules as Trip Details: the saved distance first, then the
 * GPS route distance when at least two samples exist.
 */
export function calculateTripMetrics(
  trip: TripHistoryItem,
  samples: LocationSample[],
): TripMetricValues {
  const statistics = calculateTripStatistics(samples);

  return {
    distanceKm:
      trip.distanceKm ??
      (statistics.totalSamples >= 2 ? statistics.distanceKm : null),
    durationSeconds: getDurationSeconds(trip),
    averageSpeedKmh: statistics.averageSpeedKmh,
    maximumSpeedKmh: statistics.maximumSpeedKmh,
    gpsSamples: statistics.totalSamples,
  };
}

function formatMetric(definition: MetricDefinition, metrics: TripMetricValues) {
  const value = definition.value(metrics);
  return value === null ? UNAVAILABLE : definition.format(value);
}

export function compareTrips(
  first: ComparedTrip,
  second: ComparedTrip,
): ComparisonRow[] {
  if (first.trip.id === second.trip.id) {
    throw new Error('Choose two different trips to compare.');
  }

  const firstMetrics = calculateTripMetrics(first.trip, first.samples);
  const secondMetrics = calculateTripMetrics(second.trip, second.samples);

  return COMPARISON_METRICS.map(definition => ({
    key: definition.key,
    label: definition.label,
    first: formatMetric(definition, firstMetrics),
    second: formatMetric(definition, secondMetrics),
  }));
}
