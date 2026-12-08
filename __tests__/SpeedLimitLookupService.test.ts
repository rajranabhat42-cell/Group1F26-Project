/**
 * File Name: SpeedLimitLookupService.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tests the OpenStreetMap speed-limit lookup, how matches
 * are saved to trip_samples, and how saved limits reach the trip score.
 * User Story: US09 / AB#51
 * Task: AB#52
 *
 * @format
 */

import { getUnavailableMessage } from '../src/components/TripScoreBreakdown';
import {
  SPEED_LIMIT_SOURCE,
  buildTracePoints,
  enrichSavedTripSpeedLimits,
  lookupSpeedLimits,
  matchSpeedLimits,
  resetRequestSpacing,
  saveSpeedLimits,
  splitIntoRequests,
  toSpeedLimitKmh,
  type SpeedLimitMatches,
  type TraceAttributesResponse,
} from '../src/services/SpeedLimitLookupService';
import { loadSavedTripScoreAnalysis } from '../src/services/SavedTripScoreAnalysisService';
import type { TripSaveRequest } from '../src/services/TripPersistenceService';
import type { DrivingSample } from '../src/services/TripRecordingManager';
import { onSpeedLimitsSaved } from '../src/services/SpeedLimitUpdates';
import { calculateTripScore } from '../src/services/TripScoreCalculator';
import { supabase } from '../src/supabase';

jest.mock('../src/supabase', () => ({
  supabase: {
    from: jest.fn(),
    auth: {
      getUser: jest.fn(),
    },
  },
}));

interface RecordedUpdate {
  table: string;
  values: unknown;
  filters: Array<[string, string, unknown]>;
}

let updates: RecordedUpdate[] = [];
let updateError: unknown = null;

// A small stand-in for the Supabase update builder.
function updateBuilder(table: string) {
  const record: RecordedUpdate = { table, values: null, filters: [] };
  updates.push(record);

  const builder = {
    update: (values: unknown) => {
      record.values = values;
      return builder;
    },
    eq: (column: string, value: unknown) => {
      record.filters.push(['eq', column, value]);
      return builder;
    },
    in: (column: string, value: unknown) => {
      record.filters.push(['in', column, value]);
      return builder;
    },
    is: (column: string, value: unknown) => {
      record.filters.push(['is', column, value]);
      return builder;
    },
    select: () => {
      const sequenceNos = record.filters.find(([op]) => op === 'in')?.[2];
      return Promise.resolve({
        data: updateError
          ? null
          : (sequenceNos as number[]).map(sequenceNo => ({
              sequence_no: sequenceNo,
            })),
        error: updateError,
      });
    },
  };

  return builder;
}

// GPS samples on King Street North, Waterloo (public road).
const KING_STREET: Array<[number, number]> = [
  [43.465672, -80.522505],
  [43.466843, -80.522843],
  [43.467216, -80.522939],
];

function sample(
  latitude: number,
  longitude: number,
  accuracyMeters = 5,
): DrivingSample {
  return {
    timestamp: 1764000000000,
    latitude,
    longitude,
    speedMetersPerSecond: 13,
    accuracyMeters,
    accelerationMetersPerSecondSquared: null,
  };
}

const kingStreetSamples = () =>
  KING_STREET.map(([lat, lon]) => sample(lat, lon));

// Shaped like the live Valhalla answer for King Street (6 Dec 2026).
function matchedResponse(
  speedLimit: number | undefined,
  pointCount = 3,
): TraceAttributesResponse {
  return {
    edges: [{ way_id: 466823667, speed_limit: speedLimit, length: 0.175 }],
    matched_points: Array.from({ length: pointCount }, (_, index) => ({
      type: 'matched',
      edge_index: 0,
      distance_from_trace_point: 0,
      distance_along_edge: 0.2 + index * 0.2,
    })),
  };
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

function tripFor(samples: DrivingSample[]): TripSaveRequest {
  return {
    tripId: 'trip-1',
    startedAt: 1764000000000,
    endedAt: 1764000060000,
    distanceKm: null,
    timeZone: 'America/Toronto',
    samples,
    recordingStatus: 'stopped',
  };
}

const noWait = () => Promise.resolve();

// A clock that only moves when the code waits, so spacing is exact.
function fakeClock() {
  let time = 0;
  return {
    now: () => time,
    wait: jest.fn((milliseconds: number) => {
      time += milliseconds;
      return Promise.resolve();
    }),
  };
}

beforeEach(() => {
  resetRequestSpacing();
  updates = [];
  updateError = null;
  (supabase.from as jest.Mock).mockImplementation(updateBuilder);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('US09 - Speed limit lookup', () => {
  describe('preparing samples', () => {
    test('keeps each sample at its saved sequence number', () => {
      expect(buildTracePoints(kingStreetSamples())).toEqual([
        { sequenceNo: 0, lat: 43.465672, lon: -80.522505 },
        { sequenceNo: 1, lat: 43.466843, lon: -80.522843 },
        { sequenceNo: 2, lat: 43.467216, lon: -80.522939 },
      ]);
    });

    test('skips invalid coordinates and inaccurate GPS readings', () => {
      const points = buildTracePoints([
        sample(43.4656, -80.5225),
        sample(Number.NaN, -80.5225),
        sample(43.4668, -80.5228, 80),
        sample(43.4672, -80.5229),
      ]);

      expect(points.map(point => point.sequenceNo)).toEqual([0, 3]);
    });

    test('a lone last point joins the request before it', () => {
      const points = Array.from({ length: 401 }, (_, index) => ({
        sequenceNo: index,
        lat: 43.46,
        lon: -80.52,
      }));

      expect(splitIntoRequests(points).map(request => request.length)).toEqual([
        401,
      ]);
    });
  });

  describe('reading the limit', () => {
    test('accepts whole km/h limits only', () => {
      expect(toSpeedLimitKmh(50)).toBe(50);
      expect(toSpeedLimitKmh(0)).toBeNull();
      expect(toSpeedLimitKmh(undefined)).toBeNull();
      expect(toSpeedLimitKmh('unlimited')).toBeNull();
      expect(toSpeedLimitKmh(255)).toBeNull();
    });

    test('a matched road with a limit gives every sample that limit', () => {
      const points = buildTracePoints(kingStreetSamples());

      expect([...matchSpeedLimits(points, matchedResponse(50))]).toEqual([
        [0, 50],
        [1, 50],
        [2, 50],
      ]);
    });

    test('a road without a limit stays unavailable', () => {
      const points = buildTracePoints(kingStreetSamples());

      expect([...matchSpeedLimits(points, matchedResponse(undefined))]).toEqual(
        [
          [0, null],
          [1, null],
          [2, null],
        ],
      );
    });

    test('unmatched or distant samples stay unavailable', () => {
      const points = buildTracePoints(kingStreetSamples());
      const response = matchedResponse(50);
      response.matched_points![0] = { type: 'unmatched' };
      response.matched_points![1].distance_from_trace_point = 35;

      const matches = matchSpeedLimits(points, response);

      expect(matches.get(0)).toBeNull();
      expect(matches.get(1)).toBeNull();
      expect(matches.get(2)).toBe(50);
    });

    test('a sample where two roads with different limits meet is ambiguous', () => {
      const points = buildTracePoints(kingStreetSamples()).slice(0, 2);
      const response: TraceAttributesResponse = {
        edges: [
          { way_id: 1, speed_limit: 50, length: 0.1 },
          { way_id: 2, speed_limit: 60, length: 0.1 },
        ],
        matched_points: [
          // 2 m before the change from 50 to 60.
          {
            type: 'matched',
            edge_index: 0,
            distance_from_trace_point: 1,
            distance_along_edge: 0.98,
          },
          // Well inside the 60 km/h road.
          {
            type: 'matched',
            edge_index: 1,
            distance_from_trace_point: 1,
            distance_along_edge: 0.5,
          },
        ],
      };

      const matches = matchSpeedLimits(points, response);

      expect(matches.get(0)).toBeNull();
      expect(matches.get(1)).toBe(60);
    });
  });

  describe('requests', () => {
    test('one request covers all samples on the road and names the app', async () => {
      const fetchFn = jest
        .fn()
        .mockResolvedValue(jsonResponse(matchedResponse(50)));

      const matches = await lookupSpeedLimits(kingStreetSamples(), {
        fetchFn,
        wait: noWait,
      });

      expect(fetchFn).toHaveBeenCalledTimes(1);
      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe('https://valhalla1.openstreetmap.de/trace_attributes');
      expect(init.headers['User-Agent']).toMatch(/^MobileDriverAnalytics\//);
      expect(JSON.parse(init.body).shape).toHaveLength(3);
      expect([...matches.values()]).toEqual([50, 50, 50]);
    });

    test('a failed request leaves every limit unavailable', async () => {
      const fetchFn = jest.fn().mockRejectedValue(new Error('Network down'));

      const matches = await lookupSpeedLimits(kingStreetSamples(), {
        fetchFn,
        wait: noWait,
      });

      expect([...matches.values()]).toEqual([null, null, null]);
    });

    test('a no-road answer (HTTP 400, error 444) leaves limits unavailable', async () => {
      const fetchFn = jest
        .fn()
        .mockResolvedValue(
          jsonResponse({ error_code: 444, status_code: 400 }, 400),
        );

      const matches = await lookupSpeedLimits(kingStreetSamples(), {
        fetchFn,
        wait: noWait,
      });

      expect([...matches.values()]).toEqual([null, null, null]);
    });

    test('long trips are split and requests are spaced one second apart', async () => {
      const samples = Array.from({ length: 900 }, () =>
        sample(43.4656, -80.5225),
      );
      const fetchFn = jest
        .fn()
        .mockImplementation((_url, init) =>
          Promise.resolve(
            jsonResponse(
              matchedResponse(50, JSON.parse(init.body).shape.length),
            ),
          ),
        );
      const clock = fakeClock();

      const matches = await lookupSpeedLimits(samples, {
        fetchFn,
        wait: clock.wait,
        now: clock.now,
      });

      expect(fetchFn).toHaveBeenCalledTimes(3);
      expect(clock.wait.mock.calls).toEqual([[1100], [1100]]);
      expect(matches.get(899)).toBe(50);
    });

    test('lookups for two trips at once still send requests one second apart', async () => {
      // Real timers in fake time, so each wait finishes in order.
      jest.useFakeTimers({ now: 0 });
      const sentAt: number[] = [];
      const fetchFn = jest.fn().mockImplementation(() => {
        sentAt.push(Date.now());
        return Promise.resolve(jsonResponse(matchedResponse(50)));
      });

      try {
        const bothTrips = Promise.all([
          enrichSavedTripSpeedLimits(
            { ...tripFor(kingStreetSamples()), tripId: 'trip-a' },
            { fetchFn },
          ),
          enrichSavedTripSpeedLimits(
            { ...tripFor(kingStreetSamples()), tripId: 'trip-b' },
            { fetchFn },
          ),
        ]);

        await jest.advanceTimersByTimeAsync(5000);
        await bothTrips;
      } finally {
        jest.useRealTimers();
      }

      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(sentAt[1] - sentAt[0]).toBeGreaterThanOrEqual(1100);
      expect(sentAt).toEqual([0, 1100]);
    });

    test('updates only usable limits, grouped by limit, without overwriting', async () => {
      const matches: SpeedLimitMatches = new Map([
        [0, 50],
        [1, null],
        [2, 50],
        [3, 60],
      ]);

      await expect(saveSpeedLimits('trip-1', matches)).resolves.toBe(3);

      expect(updates).toHaveLength(2);
      expect(updates[0]).toEqual({
        table: 'trip_samples',
        values: {
          road_speed_limit_kmh: 50,
          speed_limit_source: SPEED_LIMIT_SOURCE,
        },
        filters: [
          ['eq', 'trip_id', 'trip-1'],
          ['in', 'sequence_no', [0, 2]],
          ['is', 'road_speed_limit_kmh', null],
        ],
      });
      expect(updates[1].filters[1]).toEqual(['in', 'sequence_no', [3]]);
    });

    test('nothing is written when no limit is usable', async () => {
      await saveSpeedLimits('trip-1', new Map([[0, null]]));

      expect(updates).toHaveLength(0);
    });
  });

  describe('after a trip is saved', () => {
    test('looks up and saves limits for the saved trip', async () => {
      const fetchFn = jest
        .fn()
        .mockResolvedValue(jsonResponse(matchedResponse(50)));

      await expect(
        enrichSavedTripSpeedLimits(tripFor(kingStreetSamples()), {
          fetchFn,
          wait: noWait,
        }),
      ).resolves.toBe(3);
    });

    test('tells open screens when limits were saved for the trip', async () => {
      const listener = jest.fn();
      const stopListening = onSpeedLimitsSaved(listener);
      const fetchFn = jest
        .fn()
        .mockResolvedValue(jsonResponse(matchedResponse(50)));

      await enrichSavedTripSpeedLimits(tripFor(kingStreetSamples()), {
        fetchFn,
        wait: noWait,
      });
      stopListening();

      expect(listener).toHaveBeenCalledWith('trip-1');
    });

    test('does not signal a refresh when no limit was saved', async () => {
      const listener = jest.fn();
      const stopListening = onSpeedLimitsSaved(listener);
      const fetchFn = jest
        .fn()
        .mockResolvedValue(jsonResponse(matchedResponse(undefined)));

      await enrichSavedTripSpeedLimits(tripFor(kingStreetSamples()), {
        fetchFn,
        wait: noWait,
      });
      stopListening();

      expect(listener).not.toHaveBeenCalled();
    });

    test('skips interrupted trips because they never get a score', async () => {
      const fetchFn = jest.fn();

      await enrichSavedTripSpeedLimits(
        { ...tripFor(kingStreetSamples()), recordingStatus: 'incomplete' },
        { fetchFn, wait: noWait },
      );

      expect(fetchFn).not.toHaveBeenCalled();
    });

    test('never throws when saving the limits fails', async () => {
      updateError = { message: 'permission denied' };
      const fetchFn = jest
        .fn()
        .mockResolvedValue(jsonResponse(matchedResponse(50)));

      await expect(
        enrichSavedTripSpeedLimits(tripFor(kingStreetSamples()), {
          fetchFn,
          wait: noWait,
        }),
      ).resolves.toBe(0);
    });

    test('the same trip is not looked up twice at once', async () => {
      let finish: (value: Response) => void = () => undefined;
      const fetchFn = jest.fn().mockImplementation(
        () =>
          new Promise<Response>(resolve => {
            finish = resolve;
          }),
      );
      const trip = tripFor(kingStreetSamples());

      const first = enrichSavedTripSpeedLimits(trip, { fetchFn, wait: noWait });
      await expect(
        enrichSavedTripSpeedLimits(trip, { fetchFn, wait: noWait }),
      ).resolves.toBe(0);

      finish(jsonResponse(matchedResponse(50)));
      await first;

      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
  });

  // Lookup results are passed to the integrated
  // production scoring implementation.
  describe('saved limits in the trip score', () => {
    async function scoreFor(fetchFn: jest.Mock) {
      const matches = await lookupSpeedLimits(
        kingStreetSamples(),
        {
          fetchFn,
          wait: noWait,
        },
      );

      const rows = kingStreetSamples().map(
        (reading, index) => {
          const limit = matches.get(index) ?? null;

          return {
            sequence_no: index,
            recorded_at: new Date(
              reading.timestamp + index * 1000,
            ).toISOString(),
            latitude: reading.latitude,
            longitude: reading.longitude,
            speed_kmh: 46.8,
            acceleration_mps2: index === 0 ? null : 0,
            accuracy_m: reading.accuracyMeters,
            road_speed_limit_kmh: limit,
            speed_limit_source:
              limit === null
                ? null
                : SPEED_LIMIT_SOURCE,
          };
        },
      );

      (
        supabase.auth.getUser as jest.Mock
      ).mockResolvedValue({
        data: {
          user: { id: 'driver-1' },
        },
        error: null,
      });

      (
        supabase.from as jest.Mock
      ).mockImplementation((table: string) => {
        if (table === 'trips') {
          const builder = {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            maybeSingle: jest.fn().mockResolvedValue({
              data: {
                id: 'trip-1',
                recording_status: 'stopped',
              },
              error: null,
            }),
          };

          return builder;
        }

        if (table === 'trip_samples') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            order: jest.fn().mockReturnThis(),
            range: jest.fn().mockResolvedValue({
              data: rows,
              error: null,
            }),
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      });

      const analysis =
        await loadSavedTripScoreAnalysis('trip-1');

      return calculateTripScore(analysis);
    }

    test('valid limits allow a complete driving score', async () => {
      const result = await scoreFor(
        jest.fn().mockResolvedValue(
          jsonResponse(matchedResponse(50)),
        ),
      );

      expect(result.status).not.toBe('unavailable');
    });

    test('a missing limit keeps the speed-limit message', async () => {
      const result = await scoreFor(
        jest.fn().mockResolvedValue(
          jsonResponse(matchedResponse(undefined)),
        ),
      );

      expect(result.status).toBe('unavailable');

      if (result.status === 'unavailable') {
        expect(
          result.categoryStates.speeding,
        ).toBe('insufficientData');

        expect(
          getUnavailableMessage(result),
        ).toMatch(/speed limit data was missing/);
      }
    });

    test('a failed lookup keeps the speed-limit message', async () => {
      const result = await scoreFor(
        jest.fn().mockRejectedValue(
          new Error('Timed out'),
        ),
      );

      expect(result.status).toBe('unavailable');

      if (result.status === 'unavailable') {
        expect(
          result.categoryStates.speeding,
        ).toBe('insufficientData');
      }
    });
  });
});