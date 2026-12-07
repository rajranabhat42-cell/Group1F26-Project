/**
 * File Name: useTripScore.test.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tests loading, retry, denied access and trip switching for
 * the trip score hook.
 * User Story: US09 / AB#51
 * Task: AB#53
 *
 * @format
 */

import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';

import {
  TRIP_SCORE_LOAD_ERROR,
  useTripScore,
  type LoadTripAnalysis,
  type TripScoreState,
} from '../src/hooks/useTripScore';
import { notifySpeedLimitsSaved } from '../src/services/SpeedLimitUpdates';
import type { TripEventAnalysis } from '../src/services/TripScoreCalculator';

// Lets each test decide when a load finishes.
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function analysisWith(speeding: number): TripEventAnalysis {
  return {
    speeding: { status: 'completed', eventCount: speeding },
    harshBraking: { status: 'completed', eventCount: 0 },
    rapidAcceleration: { status: 'completed', eventCount: 0 },
  };
}

function scoreOf(state: TripScoreState): number | null {
  return state.status === 'loaded' && state.result.status === 'scored'
    ? state.result.totalScore
    : null;
}

describe('useTripScore', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  let latest: { state: TripScoreState; retry: () => void };

  function Harness({
    tripId,
    load,
  }: {
    tripId: string;
    load: LoadTripAnalysis;
  }) {
    latest = useTripScore(tripId, load);
    return null;
  }

  function renderHook(tripId: string, load: LoadTripAnalysis) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <Harness tripId={tripId} load={load} />,
      );
    });
  }

  function changeTrip(tripId: string, load: LoadTripAnalysis) {
    act(() => {
      renderer.update(<Harness tripId={tripId} load={load} />);
    });
  }

  afterEach(() => {
    if (renderer) {
      act(() => {
        renderer.unmount();
      });
    }
  });

  test('starts loading and then shows the score for the trip', async () => {
    const request = deferred<TripEventAnalysis | null>();
    const load = jest.fn(() => request.promise);

    renderHook('trip-a', load);

    expect(latest.state.status).toBe('loading');
    expect(load).toHaveBeenCalledWith('trip-a');

    await act(async () => {
      request.resolve(analysisWith(2));
    });

    expect(scoreOf(latest.state)).toBe(90);
  });

  test('shows an error when the trip cannot be loaded', async () => {
    const load = jest.fn(() =>
      Promise.reject(new Error('permission denied for table trips')),
    );

    renderHook('trip-a', load);
    await act(async () => {});

    expect(latest.state).toEqual({
      status: 'error',
      message: TRIP_SCORE_LOAD_ERROR,
    });
  });

  test("another driver's trip shows no score when access is denied", async () => {
    // RLS returns no row for a trip the driver does not own, so the
    // loader rejects instead of returning an empty analysis.
    const load: LoadTripAnalysis = jest.fn((tripId: string) =>
      tripId === 'other-driver-trip'
        ? Promise.reject(new Error('Trip not found'))
        : Promise.resolve(analysisWith(0)),
    );

    renderHook('other-driver-trip', load);
    await act(async () => {});

    expect(latest.state.status).toBe('error');
    expect(scoreOf(latest.state)).toBeNull();
  });

  test('retry loads the trip again', async () => {
    const load = jest
      .fn<Promise<TripEventAnalysis | null>, [string]>()
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce(analysisWith(1));

    renderHook('trip-a', load);
    await act(async () => {});
    expect(latest.state.status).toBe('error');

    act(() => {
      latest.retry();
    });
    expect(latest.state.status).toBe('loading');

    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(2);
    expect(scoreOf(latest.state)).toBe(95);
  });

  test('clears the previous score when switching trips', async () => {
    const tripB = deferred<TripEventAnalysis | null>();
    const load: LoadTripAnalysis = jest.fn((tripId: string) =>
      tripId === 'trip-a' ? Promise.resolve(analysisWith(0)) : tripB.promise,
    );

    renderHook('trip-a', load);
    await act(async () => {});
    expect(scoreOf(latest.state)).toBe(100);

    changeTrip('trip-b', load);
    expect(latest.state.status).toBe('loading');

    await act(async () => {
      tripB.resolve(analysisWith(4));
    });
    expect(scoreOf(latest.state)).toBe(80);
  });

  test('a slow response for one trip never appears on another', async () => {
    const tripA = deferred<TripEventAnalysis | null>();
    const tripB = deferred<TripEventAnalysis | null>();
    const load: LoadTripAnalysis = jest.fn((tripId: string) =>
      tripId === 'trip-a' ? tripA.promise : tripB.promise,
    );

    renderHook('trip-a', load);
    changeTrip('trip-b', load);

    await act(async () => {
      tripB.resolve(analysisWith(1));
    });
    expect(scoreOf(latest.state)).toBe(95);

    // Trip A finishes late and must be ignored.
    await act(async () => {
      tripA.resolve(analysisWith(8));
    });
    expect(scoreOf(latest.state)).toBe(95);
  });

  test('reloads the open trip when its speed limits are saved', async () => {
    const load = jest
      .fn<Promise<TripEventAnalysis | null>, [string]>()
      .mockResolvedValueOnce({ speeding: { status: 'insufficientData' } })
      .mockResolvedValueOnce(analysisWith(0));

    renderHook('trip-a', load);
    await act(async () => {});
    expect(latest.state.status).toBe('loaded');
    expect(scoreOf(latest.state)).toBeNull();

    await act(async () => {
      notifySpeedLimitsSaved('trip-a');
    });

    expect(load).toHaveBeenCalledTimes(2);
    expect(scoreOf(latest.state)).toBe(100);
  });

  test('ignores speed limits saved for a different trip', async () => {
    const load = jest.fn(() => Promise.resolve(analysisWith(0)));

    renderHook('trip-a', load);
    await act(async () => {});

    await act(async () => {
      notifySpeedLimitsSaved('trip-b');
    });

    expect(load).toHaveBeenCalledTimes(1);
  });
});
