/**
 * File Name: SavedTripDetails.test.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tests that Trip Details shows the score for the selected
 * trip and clears it when another trip is opened.
 * User Story: US09 / AB#51
 * Task: AB#53
 *
 * @format
 */

import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';

import type { LoadTripAnalysis } from '../src/hooks/useTripScore';
import SavedTripDetails from '../src/screens/SavedTripDetails';
import type { TripHistoryItem } from '../src/services/TripHistoryService';
import type { TripEventAnalysis } from '../src/services/TripScoreCalculator';

jest.mock('../src/supabase', () => ({
  supabase: { auth: { getUser: jest.fn() }, from: jest.fn() },
}));

function makeTrip(id: string): TripHistoryItem {
  return {
    id,
    startedAt: '2026-12-03T14:00:00Z',
    endedAt: '2026-12-03T14:30:00Z',
    distanceKm: 15.5,
  };
}

function completed(speeding: number): TripEventAnalysis {
  return {
    speeding: { status: 'completed', eventCount: speeding },
    harshBraking: { status: 'completed', eventCount: 1 },
    rapidAcceleration: { status: 'completed', eventCount: 3 },
  };
}

describe('SavedTripDetails', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  function output(): string {
    return JSON.stringify(renderer.toJSON());
  }

  afterEach(() => {
    if (renderer) {
      act(() => {
        renderer.unmount();
      });
    }
  });

  test('shows the trip details with its score and breakdown', async () => {
    const loadAnalysis: LoadTripAnalysis = jest.fn(() =>
      Promise.resolve(completed(2)),
    );

    await act(async () => {
      renderer = ReactTestRenderer.create(
        <SavedTripDetails
          trip={makeTrip('trip-a')}
          onBack={jest.fn()}
          loadSamples={jest.fn(() => Promise.resolve([]))}
          loadAnalysis={loadAnalysis}
        />,
      );
    });

    expect(loadAnalysis).toHaveBeenCalledWith('trip-a');
    expect(output()).toContain('Trip Details');
    expect(output()).toContain('Trip Score');
    expect(output()).toContain(
      '100 starting points, 23 points deducted, 77 out of 100.',
    );
  });

  test('shows unavailable when speed limit data is missing', async () => {
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <SavedTripDetails
          trip={makeTrip('trip-a')}
          onBack={jest.fn()}
          loadSamples={jest.fn(() => Promise.resolve([]))}
          loadAnalysis={jest.fn(() =>
            Promise.resolve({ speeding: { status: 'insufficientData' } }),
          )}
        />,
      );
    });

    expect(output()).toContain('speed limit data was missing');
    expect(output()).not.toContain('out of 100.');
  });

  test('opening another trip clears the previous score', async () => {
    let finishSecond!: (analysis: TripEventAnalysis) => void;
    const loadAnalysis: LoadTripAnalysis = jest.fn((tripId: string) =>
      tripId === 'trip-a'
        ? Promise.resolve(completed(0))
        : new Promise<TripEventAnalysis>(resolve => {
            finishSecond = resolve;
          }),
    );
    const loadSamples = jest.fn(() => Promise.resolve([]));

    await act(async () => {
      renderer = ReactTestRenderer.create(
        <SavedTripDetails
          trip={makeTrip('trip-a')}
          onBack={jest.fn()}
          loadSamples={loadSamples}
          loadAnalysis={loadAnalysis}
        />,
      );
    });
    expect(output()).toContain('87 out of 100.');

    await act(async () => {
      renderer.update(
        <SavedTripDetails
          trip={makeTrip('trip-b')}
          onBack={jest.fn()}
          loadSamples={loadSamples}
          loadAnalysis={loadAnalysis}
        />,
      );
    });
    expect(output()).toContain('Loading trip score...');
    expect(output()).not.toContain('87 out of 100.');

    await act(async () => {
      finishSecond(completed(4));
    });
    expect(output()).toContain('67 out of 100.');
  });
});
