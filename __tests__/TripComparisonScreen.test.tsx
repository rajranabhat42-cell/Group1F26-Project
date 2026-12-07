/**
 * File Name: TripComparisonScreen.test.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tests trip selection, loading, empty, missing data, denied
 * access and stale results on the trip comparison screen.
 * User Story: US10 / AB#55
 * Task: AB#61
 *
 * @format
 */

jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn(),
  },
}));

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';

import TripComparisonScreen, {
  COMPARISON_LOAD_ERROR,
} from '../src/screens/TripComparisonScreen';
import type { ComparedTrip } from '../src/services/TripComparisonService';
import type { TripHistoryItem } from '../src/services/TripHistoryService';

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

function owned(tripId: string): ComparedTrip {
  return { trip: trips.find(trip => trip.id === tripId)!, samples: [] };
}

describe('TripComparisonScreen', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  function renderScreen(
    props: Partial<React.ComponentProps<typeof TripComparisonScreen>> = {},
  ) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <TripComparisonScreen
          trips={trips}
          loadTrip={jest.fn((tripId: string) =>
            Promise.resolve(owned(tripId)),
          )}
          onBack={jest.fn()}
          {...props}
        />,
      );
    });
  }

  function press(testID: string) {
    act(() => {
      renderer.root.findAllByProps({ testID })[0].props.onPress();
    });
  }

  async function pressAsync(testID: string) {
    await act(async () => {
      renderer.root.findAllByProps({ testID })[0].props.onPress();
    });
  }

  function has(testID: string): boolean {
    return renderer.root.findAllByProps({ testID }).length > 0;
  }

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

  test('shows an empty state with fewer than two trips', () => {
    renderScreen({ trips: [trips[0]] });

    expect(has('comparison-empty')).toBe(true);
    expect(has('compare-selected-trips')).toBe(false);
  });

  test('shows a loading state while trips load', () => {
    renderScreen({ trips: [], isLoadingTrips: true });

    expect(has('comparison-trips-loading')).toBe(true);
  });

  test('needs two distinct trips before comparing', () => {
    const loadTrip = jest.fn((tripId: string) =>
      Promise.resolve(owned(tripId)),
    );
    renderScreen({ loadTrip });

    press('compare-trip-trip-a');
    // Pressing the same trip again removes it instead of selecting it twice.
    press('compare-trip-trip-a');
    press('compare-trip-trip-a');

    const button = renderer.root.findAllByProps({
      testID: 'compare-selected-trips',
    })[0];
    expect(button.props.disabled).toBe(true);
    expect(output()).toContain('Select 1 more');
    expect(loadTrip).not.toHaveBeenCalled();
  });

  test('allows at most two selected trips', () => {
    renderScreen();

    press('compare-trip-trip-a');
    press('compare-trip-trip-b');
    press('compare-trip-trip-c');

    expect(output()).toContain('Selected as Trip 1');
    expect(output()).toContain('Selected as Trip 2');
    expect(output()).not.toContain('Selected as Trip 3');
  });

  test('compares two owned trips side by side with missing values unavailable', async () => {
    const loadTrip = jest.fn((tripId: string) =>
      Promise.resolve(owned(tripId)),
    );
    renderScreen({ loadTrip });

    press('compare-trip-trip-a');
    press('compare-trip-trip-b');
    await pressAsync('compare-selected-trips');

    expect(loadTrip).toHaveBeenCalledWith('trip-a');
    expect(loadTrip).toHaveBeenCalledWith('trip-b');
    expect(has('comparison-results')).toBe(true);

    const distance = JSON.stringify(
      renderer.root
        .findAllByProps({ testID: 'comparison-row-distance' })[0]
        .findAllByType(Text)
        .map(node => node.props.children),
    );
    expect(distance).toContain('15.50 km');
    expect(distance).toContain('Unavailable');
  });

  test("another driver's trip shows an error and no comparison", async () => {
    const loadTrip = jest.fn((tripId: string) =>
      tripId === 'trip-b'
        ? Promise.reject(new Error('This trip is not available.'))
        : Promise.resolve(owned(tripId)),
    );
    renderScreen({ loadTrip });

    press('compare-trip-trip-a');
    press('compare-trip-trip-b');
    await pressAsync('compare-selected-trips');

    expect(output()).toContain(COMPARISON_LOAD_ERROR);
    expect(has('comparison-results')).toBe(false);
  });

  test('shows loading while the comparison is fetched', async () => {
    let finish!: (value: ComparedTrip) => void;
    const pending = new Promise<ComparedTrip>(resolve => {
      finish = resolve;
    });
    renderScreen({ loadTrip: jest.fn(() => pending) });

    press('compare-trip-trip-a');
    press('compare-trip-trip-c');
    press('compare-selected-trips');

    expect(has('comparison-loading')).toBe(true);

    await act(async () => {
      finish(owned('trip-a'));
    });
  });

  test('changing the selection drops a comparison still loading', async () => {
    let finish!: () => void;
    const gate = new Promise<void>(resolve => {
      finish = resolve;
    });
    const loadTrip = jest.fn(async (tripId: string) => {
      await gate;
      return owned(tripId);
    });
    renderScreen({ loadTrip });

    press('compare-trip-trip-a');
    press('compare-trip-trip-c');
    press('compare-selected-trips');
    press('compare-trip-trip-c');

    await act(async () => {
      finish();
    });

    expect(has('comparison-results')).toBe(false);
  });
});
