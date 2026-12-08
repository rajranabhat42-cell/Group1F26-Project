/**
 * File Name: TripComparisonScreen.test.tsx
 * Project: Mobile Driver Analytics System
 * Description: Tests comparison selectors,
 * statistics, scores, errors and stale requests.
 */

jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn(),
  },
}));

jest.mock(
  '../src/services/SavedTripScoreAnalysisService',
  () => ({
    loadSavedTripScoreAnalysis: jest.fn(),
  }),
);

import React from 'react';

import { Text } from 'react-native';

import ReactTestRenderer, {
  act,
} from 'react-test-renderer';

import TripComparisonScreen, {
  COMPARISON_LOAD_ERROR,
} from '../src/screens/TripComparisonScreen';

import {
  loadSavedTripScoreAnalysis,
} from '../src/services/SavedTripScoreAnalysisService';

import type {
  ComparedTrip,
} from '../src/services/TripComparisonService';

import type {
  TripHistoryItem,
} from '../src/services/TripHistoryService';

const mockLoadAnalysis =
  jest.mocked(loadSavedTripScoreAnalysis);

const trips: TripHistoryItem[] = [
  {
    id: 'trip-a',
    startedAt: '2026-12-03T14:00:00Z',
    endedAt: '2026-12-03T14:30:00Z',
    distanceKm: 15.5,
  },
  {
    id: 'trip-b',
    startedAt: '2026-12-04T09:00:00Z',
    endedAt: null,
    distanceKm: null,
  },
  {
    id: 'trip-c',
    startedAt: '2026-12-05T09:00:00Z',
    endedAt: '2026-12-05T09:10:00Z',
    distanceKm: 4,
  },
];

function owned(
  tripId: string,
): ComparedTrip {
  return {
    trip: trips.find(
      trip => trip.id === tripId,
    )!,
    samples: [],
  };
}

describe('TripComparisonScreen', () => {
  let renderer:
    ReactTestRenderer.ReactTestRenderer;

  beforeEach(() => {
    mockLoadAnalysis.mockReset();

    mockLoadAnalysis.mockResolvedValue({
      speeding: {
        status: 'insufficientData',
      },
      harshBraking: {
        status: 'insufficientData',
      },
      rapidAcceleration: {
        status: 'insufficientData',
      },
    });
  });

  function renderScreen(
    props: Partial<
      React.ComponentProps<
        typeof TripComparisonScreen
      >
    > = {},
  ) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <TripComparisonScreen
          trips={trips}
          loadTrip={jest.fn(
            (tripId: string) =>
              Promise.resolve(
                owned(tripId),
              ),
          )}
          onBack={jest.fn()}
          {...props}
        />,
      );
    });
  }

  function press(testID: string) {
    act(() => {
      renderer.root.findAllByProps({
        testID,
      })[0].props.onPress();
    });
  }

  async function pressAsync(
    testID: string,
  ) {
    await act(async () => {
      await renderer.root.findAllByProps({
        testID,
      })[0].props.onPress();
    });
  }

  function selectTrip(
    slot: 'a' | 'b',
    tripId: string,
  ) {
    press(`select-trip-${slot}`);
    press(`compare-trip-${tripId}`);
  }

  function has(testID: string): boolean {
    return (
      renderer.root.findAllByProps({
        testID,
      }).length > 0
    );
  }

  function output(): string {
    return JSON.stringify(
      renderer.toJSON(),
    );
  }

  function rowText(key: string): string {
    return JSON.stringify(
      renderer.root
        .findAllByProps({
          testID: `comparison-row-${key}`,
        })[0]
        .findAllByType(Text)
        .map(node => node.props.children),
    );
  }

  afterEach(() => {
    if (renderer) {
      act(() => {
        renderer.unmount();
      });
    }

    jest.clearAllMocks();
  });

  test('shows an empty state with fewer than two trips', () => {
    renderScreen({
      trips: [trips[0]],
    });

    expect(
      has('comparison-empty'),
    ).toBe(true);

    expect(
      has('compare-selected-trips'),
    ).toBe(false);
  });

  test('shows a loading state while trips load', () => {
    renderScreen({
      trips: [],
      isLoadingTrips: true,
    });

    expect(
      has('comparison-trips-loading'),
    ).toBe(true);
  });

  test('shows compact trip selectors', () => {
    renderScreen();

    expect(
      has('select-trip-a'),
    ).toBe(true);

    expect(
      has('select-trip-b'),
    ).toBe(true);

    expect(
      has('compare-selected-trips'),
    ).toBe(true);

    expect(
      has('compare-trip-trip-a'),
    ).toBe(false);
  });

  test('requires two distinct selected trips', () => {
    const loadTrip = jest.fn(
      (tripId: string) =>
        Promise.resolve(
          owned(tripId),
        ),
    );

    renderScreen({ loadTrip });

    selectTrip('a', 'trip-a');

    press('select-trip-b');

    const duplicate =
      renderer.root.findAllByProps({
        testID: 'compare-trip-trip-a',
      })[0];

    expect(
      duplicate.props.disabled,
    ).toBe(true);

    act(() => {
      duplicate.props.onPress();
    });

    press('close-trip-picker');

    const compareButton =
      renderer.root.findAllByProps({
        testID: 'compare-selected-trips',
      })[0];

    expect(
      compareButton.props.disabled,
    ).toBe(true);

    expect(output()).toContain(
      'Select 1 more',
    );

    expect(loadTrip)
      .not.toHaveBeenCalled();
  });

  test('allows a selected trip to be replaced', async () => {
    const loadTrip = jest.fn(
      (tripId: string) =>
        Promise.resolve(
          owned(tripId),
        ),
    );

    renderScreen({ loadTrip });

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-b');
    selectTrip('a', 'trip-c');

    await pressAsync(
      'compare-selected-trips',
    );

    expect(loadTrip)
      .toHaveBeenCalledWith('trip-c');

    expect(loadTrip)
      .toHaveBeenCalledWith('trip-b');

    expect(loadTrip)
      .not.toHaveBeenCalledWith('trip-a');
  });

  test('allows a selection to be cleared', () => {
    renderScreen();

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-b');

    press('select-trip-a');
    press('clear-trip-selection');

    const button =
      renderer.root.findAllByProps({
        testID: 'compare-selected-trips',
      })[0];

    expect(
      button.props.disabled,
    ).toBe(true);

    expect(output()).toContain(
      'Select 1 more',
    );
  });

  test('compares owned trips with missing values unavailable', async () => {
    const loadTrip = jest.fn(
      (tripId: string) =>
        Promise.resolve(
          owned(tripId),
        ),
    );

    renderScreen({ loadTrip });

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-b');

    await pressAsync(
      'compare-selected-trips',
    );

    expect(loadTrip)
      .toHaveBeenCalledWith('trip-a');

    expect(loadTrip)
      .toHaveBeenCalledWith('trip-b');

    expect(
      has('comparison-results'),
    ).toBe(true);

    expect(
      rowText('distance'),
    ).toContain('15.50 km');

    expect(
      rowText('distance'),
    ).toContain('—');
  });

  test('another driver trip shows an error and no comparison', async () => {
    const loadTrip = jest.fn(
      (tripId: string) =>
        tripId === 'trip-b'
          ? Promise.reject(
              new Error(
                'This trip is not available.',
              ),
            )
          : Promise.resolve(
              owned(tripId),
            ),
    );

    renderScreen({ loadTrip });

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-b');

    await pressAsync(
      'compare-selected-trips',
    );

    expect(output()).toContain(
      COMPARISON_LOAD_ERROR,
    );

    expect(
      has('comparison-results'),
    ).toBe(false);

    expect(mockLoadAnalysis)
      .not.toHaveBeenCalled();
  });

  test('shows loading while comparison is fetched', async () => {
    let finish!: () => void;

    const gate = new Promise<void>(
      resolve => {
        finish = resolve;
      },
    );

    const loadTrip = jest.fn(
      async (tripId: string) => {
        await gate;

        return owned(tripId);
      },
    );

    renderScreen({ loadTrip });

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-c');

    press('compare-selected-trips');

    expect(
      has('comparison-loading'),
    ).toBe(true);

    await act(async () => {
      finish();
    });

    expect(
      has('comparison-results'),
    ).toBe(true);
  });

  test('changing selection drops stale comparison results', async () => {
    let finish!: () => void;

    const gate = new Promise<void>(
      resolve => {
        finish = resolve;
      },
    );

    const loadTrip = jest.fn(
      async (tripId: string) => {
        await gate;

        return owned(tripId);
      },
    );

    renderScreen({ loadTrip });

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-c');

    press('compare-selected-trips');

    selectTrip('b', 'trip-b');

    await act(async () => {
      finish();
    });

    expect(
      has('comparison-results'),
    ).toBe(false);
  });

  test('compares individual scores and event counts', async () => {
    mockLoadAnalysis
      .mockResolvedValueOnce({
        speeding: {
          status: 'completed',
          eventCount: 2,
        },
        harshBraking: {
          status: 'completed',
          eventCount: 1,
        },
        rapidAcceleration: {
          status: 'completed',
          eventCount: 0,
        },
      })
      .mockResolvedValueOnce({
        speeding: {
          status: 'completed',
          eventCount: 0,
        },
        harshBraking: {
          status: 'completed',
          eventCount: 0,
        },
        rapidAcceleration: {
          status: 'completed',
          eventCount: 0,
        },
      });

    renderScreen();

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-c');

    await pressAsync(
      'compare-selected-trips',
    );

    expect(
      rowText('score'),
    ).toContain('86/100');

    expect(
      rowText('score'),
    ).toContain('100/100');

    expect(
      rowText('speeding'),
    ).toContain('2');
  });

  test('does not fabricate unavailable scores', async () => {
    renderScreen();

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-b');

    await pressAsync(
      'compare-selected-trips',
    );

    expect(
      rowText('score'),
    ).toContain('—');

    expect(
      rowText('score'),
    ).not.toContain('100/100');
  });

  test('preserves statistics when score retrieval fails', async () => {
    mockLoadAnalysis.mockRejectedValue(
      new Error('Score retrieval failed'),
    );

    renderScreen();

    selectTrip('a', 'trip-a');
    selectTrip('b', 'trip-b');

    await pressAsync(
      'compare-selected-trips',
    );

    expect(
      has('comparison-results'),
    ).toBe(true);

    expect(
      rowText('distance'),
    ).toContain('15.50 km');

    expect(
      rowText('score'),
    ).toContain('—');
  });
});