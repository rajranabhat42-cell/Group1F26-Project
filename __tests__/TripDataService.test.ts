/**
 * File Name: TripDataService.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tests owned trip loading, denied access to another
 * driver's trip and the score input built from saved samples.
 * User Story: US09 / AB#51, US10 / AB#55
 * Task: AB#53, AB#61
 *
 * @format
 */

import {
  TripAccessError,
  buildSavedTripAnalysis,
  loadOwnTrip,
  loadOwnTrips,
  loadTripScoreAnalysis,
  toLocationSample,
  toTripHistoryItem,
} from '../src/services/TripDataService';
import { calculateTripScore } from '../src/services/TripScoreCalculator';
import { supabase } from '../src/supabase';

jest.mock('../src/supabase', () => ({
  supabase: {
    auth: { getUser: jest.fn() },
    from: jest.fn(),
  },
}));

type Result = { data: unknown; error: unknown };

interface RecordedQuery {
  table: string;
  filters: Array<[string, unknown]>;
}

let queries: RecordedQuery[] = [];
let results: Record<string, Result> = {};

// A small stand-in for the Supabase query builder.
function queryFor(table: string) {
  const query: RecordedQuery = { table, filters: [] };
  queries.push(query);

  const result = () =>
    Promise.resolve(results[table] ?? { data: null, error: null });

  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      query.filters.push([column, value]);
      return builder;
    },
    order: result,
    maybeSingle: result,
  };

  return builder;
}

const limitedSample = {
  recorded_at: '2026-12-03T14:00:00Z',
  latitude: '43.45',
  longitude: '-80.49',
  speed_kmh: '36',
  accuracy_m: '5',
  road_speed_limit_kmh: '50',
  speed_limit_source: 'posted',
};

const unlimitedSample = {
  ...limitedSample,
  road_speed_limit_kmh: null,
  speed_limit_source: null,
};

beforeEach(() => {
  queries = [];
  results = {};
  (supabase.auth.getUser as jest.Mock).mockResolvedValue({
    data: { user: { id: 'driver-1' } },
    error: null,
  });
  (supabase.from as jest.Mock).mockImplementation(queryFor);
});

describe('row conversion', () => {
  test('converts numeric strings from Supabase', () => {
    expect(
      toTripHistoryItem({
        id: 'trip-1',
        start_time: '2026-12-03T14:00:00Z',
        end_time: null,
        distance_km: '12.5',
      }),
    ).toEqual({
      id: 'trip-1',
      startedAt: '2026-12-03T14:00:00Z',
      endedAt: null,
      distanceKm: 12.5,
    });

    const location = toLocationSample(limitedSample);
    expect(location.speedMetersPerSecond).toBeCloseTo(10);
    expect(location.latitude).toBe(43.45);
  });

  test('a missing speed stays null instead of zero', () => {
    expect(
      toLocationSample({ ...limitedSample, speed_kmh: null })
        .speedMetersPerSecond,
    ).toBeNull();
  });
});

describe('buildSavedTripAnalysis', () => {
  test('missing speed limit data never produces a score of 100', () => {
    const analysis = buildSavedTripAnalysis([unlimitedSample, limitedSample]);

    expect(analysis.speeding).toEqual({ status: 'insufficientData' });
    expect(calculateTripScore(analysis)).toMatchObject({
      status: 'unavailable',
      reason: 'insufficientData',
    });
  });

  test('fewer than two samples cannot be scored', () => {
    expect(calculateTripScore(buildSavedTripAnalysis([limitedSample])))
      .toMatchObject({ status: 'unavailable', reason: 'insufficientData' });
  });

  test('without saved event results the categories stay missing', () => {
    const analysis = buildSavedTripAnalysis([limitedSample, limitedSample]);

    expect(analysis).toEqual({});
    expect(calculateTripScore(analysis)).toMatchObject({
      status: 'unavailable',
      reason: 'missingAnalysis',
    });
  });
});

describe('loading owned trips', () => {
  test('only asks for the signed-in driver trips', async () => {
    results.trips = {
      data: [
        {
          id: 'trip-1',
          start_time: '2026-12-03T14:00:00Z',
          end_time: '2026-12-03T14:30:00Z',
          distance_km: 15.5,
        },
      ],
      error: null,
    };

    const trips = await loadOwnTrips();

    expect(trips).toHaveLength(1);
    expect(queries[0].filters).toContainEqual(['driver_id', 'driver-1']);
  });

  test("another driver's trip is denied and its samples are never read", async () => {
    // RLS and the driver filter return no row for someone else's trip.
    results.trips = { data: null, error: null };

    await expect(loadOwnTrip('other-driver-trip')).rejects.toBeInstanceOf(
      TripAccessError,
    );
    await expect(
      loadTripScoreAnalysis('other-driver-trip'),
    ).rejects.toBeInstanceOf(TripAccessError);

    expect(queries.some(query => query.table === 'trip_samples')).toBe(false);
    expect(queries[0].filters).toEqual([
      ['id', 'other-driver-trip'],
      ['driver_id', 'driver-1'],
    ]);
  });

  test('a signed-out user cannot load trips', async () => {
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(loadOwnTrips()).rejects.toBeInstanceOf(TripAccessError);
    expect(queries).toHaveLength(0);
  });

  test('loads an owned trip with its samples', async () => {
    results.trips = {
      data: {
        id: 'trip-1',
        start_time: '2026-12-03T14:00:00Z',
        end_time: '2026-12-03T14:30:00Z',
        distance_km: '15.5',
      },
      error: null,
    };
    results.trip_samples = {
      data: [limitedSample, unlimitedSample],
      error: null,
    };

    const owned = await loadOwnTrip('trip-1');

    expect(owned.trip.distanceKm).toBe(15.5);
    expect(owned.samples).toHaveLength(2);
  });

  test('a database error is reported without its details', async () => {
    results.trips = { data: null, error: { message: 'relation secret' } };

    await expect(loadOwnTrips()).rejects.toThrow('Could not load your trips.');
  });
});
