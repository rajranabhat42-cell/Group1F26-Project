/**
 * File Name: TestTripSimulationService.test.ts
 * Project: Mobile Driver Analytics System
 * Description: Tests CSV simulation, speed limit
 * coverage, event detection and provisional scoring.
 */

import {
  analyzeTestTrip,
} from '../src/services/TestTripSimulationService';

import {
  PROFESSOR_TEST_TRIP_CSV,
} from '../src/generated/ProfessorTestTrip';

jest.mock('../src/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

function createCsv(
  sampleCount: number,
  speedKmh = 75,
): string {
  const header =
    'Timestamp,Latitude,Longitude,Speed (km/h),Speed source';

  const rows = Array.from(
    { length: sampleCount },
    (_, index) => {
      const seconds = String(index).padStart(2, '0');

      return `"09/12/2026, 03:18:${seconds} PM",43.4500,-80.4900,${speedKmh},GPS`;
    },
  );

  return [header, ...rows].join('\n');
}

function createLimits(
  sampleCount: number,
  limit = 60,
): Map<number, number | null> {
  return new Map(
    Array.from(
      { length: sampleCount },
      (_, index) => [index, limit],
    ),
  );
}

describe('TestTripSimulationService', () => {
  it('analyzes the professor-provided dataset', () => {
    const result = analyzeTestTrip(
      PROFESSOR_TEST_TRIP_CSV,
    );

    expect(result.trip.originalRows).toBe(622);
    expect(result.samples).toHaveLength(616);
    expect(result.trip.duplicateTimestamps).toBe(6);

    expect(result.statistics.durationSeconds).toBe(662);

    expect(
      result.statistics.maximumSpeedKmh,
    ).toBeCloseTo(83.7, 1);

    expect(
      result.statistics.distanceKm,
    ).toBeCloseTo(6.64, 2);

    expect(
      result.statistics.averageSpeedKmh,
    ).toBeCloseTo(38.1, 1);
  });

  it('does not invent road speed limits', () => {
    const result = analyzeTestTrip(createCsv(10));

    expect(result.matchedSamples).toBe(0);
    expect(result.unmatchedSamples).toBe(10);
    expect(result.coveragePercent).toBe(0);
    expect(result.speedingComplete).toBe(false);
    expect(result.score.status).toBe('unavailable');
    expect(result.provisionalScore).toBeNull();
  });

  it('calculates complete coverage correctly', () => {
    const result = analyzeTestTrip(
      createCsv(10),
      createLimits(10),
    );

    expect(result.matchedSamples).toBe(10);
    expect(result.unmatchedSamples).toBe(0);
    expect(result.coveragePercent).toBe(100);
    expect(result.speedingComplete).toBe(true);
  });

  it('calculates partial coverage correctly', () => {
    const result = analyzeTestTrip(
      createCsv(10),
      createLimits(8),
    );

    expect(result.matchedSamples).toBe(8);
    expect(result.unmatchedSamples).toBe(2);
    expect(result.coveragePercent).toBe(80);
    expect(result.speedingComplete).toBe(false);
  });

  it('detects speeding using matched road limits', () => {
    const result = analyzeTestTrip(
      createCsv(10, 75),
      createLimits(10, 60),
    );

    expect(result.speedingCount).toBe(10);
    expect(result.brakingCount).toBe(0);
    expect(result.accelerationCount).toBe(0);
  });

  it('does not detect speeding at the exact threshold', () => {
    const result = analyzeTestTrip(
      createCsv(10, 70),
      createLimits(10, 60),
    );

    expect(result.speedingCount).toBe(0);
  });

  it('returns a full score when complete data has no events', () => {
    const result = analyzeTestTrip(
      createCsv(10, 50),
      createLimits(10, 60),
    );

    expect(result.score.status).toBe('scored');

    if (result.score.status === 'scored') {
      expect(result.score.totalScore).toBe(100);
    }

    expect(result.provisionalScore).toBeNull();
  });

  it('applies the maximum speeding deduction', () => {
    const result = analyzeTestTrip(
      createCsv(10, 75),
      createLimits(10, 60),
    );

    expect(result.knownSpeedingDeduction).toBe(40);
    expect(result.speedingCapReached).toBe(true);
    expect(result.score.status).toBe('scored');

    if (result.score.status === 'scored') {
      expect(result.score.totalScore).toBe(60);
    }
  });

  it('calculates a provisional score when the speeding cap is reached', () => {
    const result = analyzeTestTrip(
      createCsv(10, 75),
      createLimits(8, 60),
    );

    expect(result.speedingCount).toBe(8);
    expect(result.speedingComplete).toBe(false);
    expect(result.speedingCapReached).toBe(true);

    expect(result.score.status).toBe('unavailable');
    expect(result.provisionalScore?.status).toBe('scored');

    if (result.provisionalScore?.status === 'scored') {
      expect(
        result.provisionalScore.totalScore,
      ).toBe(60);
    }
  });

  it('does not calculate a provisional score below the deduction cap', () => {
    const result = analyzeTestTrip(
      createCsv(10, 75),
      createLimits(7, 60),
    );

    expect(result.speedingCount).toBe(7);
    expect(result.knownSpeedingDeduction).toBe(35);
    expect(result.speedingCapReached).toBe(false);
    expect(result.provisionalScore).toBeNull();
  });

  it('rejects invalid road speed limits', () => {
    const limits = new Map<number, number | null>([
      [0, 0],
      [1, -10],
      [2, 150],
      [3, Number.NaN],
      [4, Number.POSITIVE_INFINITY],
      [5, 60],
      [6, null],
      [7, 60.5],
    ]);

    const result = analyzeTestTrip(
      createCsv(10),
      limits,
    );

    expect(result.matchedSamples).toBe(1);
    expect(result.unmatchedSamples).toBe(9);
  });

  it('groups consecutive speeding measurements into episodes', () => {
    const result = analyzeTestTrip(
      createCsv(10, 75),
      createLimits(10, 60),
    );

    expect(result.speedingCount).toBe(10);
    expect(result.speedingEpisodeCount).toBe(1);

    expect(
      result.speedingEpisodes[0].measurementCount,
    ).toBe(10);

    expect(
      result.longestSpeedingEpisodeSeconds,
    ).toBe(9);

    expect(
      result.totalObservedSpeedingDurationSeconds,
    ).toBe(9);

    expect(
      result.maximumSpeedingExcessKmh,
    ).toBeCloseTo(15);
  });

  it('separates episodes across unmatched measurements', () => {
    const limits = createLimits(10, 60);

    limits.delete(4);

    const result = analyzeTestTrip(
      createCsv(10, 75),
      limits,
    );

    expect(result.speedingCount).toBe(9);
    expect(result.speedingEpisodeCount).toBe(2);

    expect(
      result.speedingEpisodes[0].measurementCount,
    ).toBe(4);

    expect(
      result.speedingEpisodes[1].measurementCount,
    ).toBe(5);

    expect(
      result.totalObservedSpeedingDurationSeconds,
    ).toBe(7);
  });

  it('does not change measurement-based scoring when episodes are grouped', () => {
    const result = analyzeTestTrip(
      createCsv(10, 75),
      createLimits(10, 60),
    );

    expect(result.speedingEpisodeCount).toBe(1);
    expect(result.speedingCount).toBe(10);
    expect(result.knownSpeedingDeduction).toBe(40);

    if (result.score.status === 'scored') {
      expect(result.score.totalScore).toBe(60);
    }
  });
});