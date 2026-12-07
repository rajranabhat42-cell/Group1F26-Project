/**
 * File Name: TestTripSimulationService.ts
 * Project: Mobile Driver Analytics System
 * Description: Analyzes professor-provided test trip data
 * independently from real driver recordings.
 */

import {
  parseTestTripCsv,
} from './TestTripCsvParser';

import {
  EventDetectionService,
  type EventDetectionSample,
} from './EventDetectionService';

import {
  calculateTripStatistics,
} from './TripStatisticsService';

import {
  calculateTripScore,
  type TripEventAnalysis,
} from './TripScoreCalculator';

import {
  SPEED_LIMIT_SOURCE,
  toSpeedLimitKmh,
  type SpeedLimitMatches,
} from './SpeedLimitLookupService';

import {
  groupSpeedingEpisodes,
} from './SpeedingEpisodeService';

const SPEEDING_POINTS_PER_EVENT = 5;
const MAX_SPEEDING_DEDUCTION = 40;

export function analyzeTestTrip(
  csv: string,
  speedLimits: SpeedLimitMatches = new Map(),
) {
  const trip = parseTestTripCsv(csv);

  const samples: EventDetectionSample[] =
    trip.samples.map(sample => {
      const limit = toSpeedLimitKmh(
        speedLimits.get(sample.sequenceNo),
      );

      return {
        ...sample,
        roadSpeedLimitKmh: limit,
        speedLimitSource:
          limit !== null
            ? SPEED_LIMIT_SOURCE
            : null,
      };
    });

  // Calculate general trip statistics.
  const statistics =
    calculateTripStatistics(samples);

  // Detect individual driving event measurements.
  const detector = new EventDetectionService();

  const events = detector.detectEvents(samples);

  const speedingCount = events.filter(
    event => event.eventType === 'speeding',
  ).length;

  const brakingCount = events.filter(
    event => event.eventType === 'harsh_braking',
  ).length;

  const accelerationCount = events.filter(
    event =>
      event.eventType === 'rapid_acceleration',
  ).length;

  /*
   * Group consecutive speeding measurements into
   * episodes for presentation.
   *
   * Individual measurements remain the basis
   * of the existing score-v1 calculation.
   */
  const speedingEpisodes =
    groupSpeedingEpisodes(events);

  const speedingEpisodeCount =
    speedingEpisodes.length;

  const longestSpeedingEpisodeSeconds =
    speedingEpisodes.reduce(
      (longest, episode) =>
        Math.max(
          longest,
          episode.durationSeconds,
        ),
      0,
    );

  const maximumSpeedingExcessKmh =
    speedingEpisodes.length > 0
      ? speedingEpisodes.reduce(
          (maximum, episode) =>
            Math.max(
              maximum,
              episode.maximumExcessKmh,
            ),
          0,
        )
      : null;

  /*
   * Total observed duration across detected episodes.
   * This does not estimate speeding during missing
   * or unmatched measurements.
   */
  const totalObservedSpeedingDurationSeconds =
    speedingEpisodes.reduce(
      (total, episode) =>
        total + episode.durationSeconds,
      0,
    );

  // Determine road speed limit coverage.
  const matchedSamples = samples.filter(
    sample => sample.roadSpeedLimitKmh !== null,
  ).length;

  const unmatchedSamples =
    samples.length - matchedSamples;

  const coveragePercent =
    samples.length > 0
      ? (matchedSamples / samples.length) * 100
      : 0;

  const sufficientData = samples.length >= 2;

  const speedingComplete =
    sufficientData &&
    samples.every(
      sample =>
        sample.roadSpeedLimitKmh !== null &&
        sample.speedLimitSource !== null &&
        sample.speedMetersPerSecond !== null &&
        Number.isFinite(
          sample.speedMetersPerSecond,
        ) &&
        sample.speedMetersPerSecond >= 0,
    );

  const accelerationComplete =
    sufficientData &&
    samples.slice(1).every(
      sample =>
        sample.accelerationMetersPerSecondSquared !==
          null &&
        Number.isFinite(
          sample.accelerationMetersPerSecondSquared,
        ),
    );

  // Prepare the event analysis for score-v1.
  const analysis: TripEventAnalysis = {
    speeding: speedingComplete
      ? {
          status: 'completed',
          eventCount: speedingCount,
        }
      : {
          status: 'insufficientData',
        },

    harshBraking: accelerationComplete
      ? {
          status: 'completed',
          eventCount: brakingCount,
        }
      : {
          status: 'insufficientData',
        },

    rapidAcceleration: accelerationComplete
      ? {
          status: 'completed',
          eventCount: accelerationCount,
        }
      : {
          status: 'insufficientData',
        },
  };

  /*
   * Standard scoring requires complete analysis
   * of every driving event category.
   */
  const score = calculateTripScore(analysis);

  const knownSpeedingDeduction = Math.min(
    speedingCount * SPEEDING_POINTS_PER_EVENT,
    MAX_SPEEDING_DEDUCTION,
  );

  const speedingCapReached =
    knownSpeedingDeduction ===
    MAX_SPEEDING_DEDUCTION;

  /*
   * A provisional simulation score can be calculated
   * when the known speeding deductions have already
   * reached their maximum.
   *
   * Additional speeding measurements cannot reduce
   * the score further under score-v1.
   *
   * Missing road limits remain unavailable.
   */
  const canCalculateProvisionalScore =
    score.status === 'unavailable' &&
    !speedingComplete &&
    sufficientData &&
    accelerationComplete &&
    speedingCapReached;

  const provisionalScore =
    canCalculateProvisionalScore
      ? calculateTripScore({
          speeding: {
            status: 'completed',
            eventCount: speedingCount,
          },

          harshBraking: {
            status: 'completed',
            eventCount: brakingCount,
          },

          rapidAcceleration: {
            status: 'completed',
            eventCount: accelerationCount,
          },
        })
      : null;

  return {
    trip,
    samples,
    statistics,
    events,

    // Individual driving measurements.
    speedingCount,
    brakingCount,
    accelerationCount,

    // Grouped speeding episodes.
    speedingEpisodes,
    speedingEpisodeCount,
    longestSpeedingEpisodeSeconds,
    maximumSpeedingExcessKmh,
    totalObservedSpeedingDurationSeconds,

    // Data quality and coverage.
    matchedSamples,
    unmatchedSamples,
    speedingComplete,
    accelerationComplete,
    coveragePercent,

    // Scoring information.
    knownSpeedingDeduction,
    speedingCapReached,
    analysis,
    score,
    provisionalScore,
  };
}