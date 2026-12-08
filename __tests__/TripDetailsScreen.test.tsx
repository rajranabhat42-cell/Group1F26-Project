/**
 * File Name: TripDetailsScreen.test.tsx
 * Project: Mobile Driver Analytics System
 * User Story: US07 / AB#46
 * Description: Tests trip details, statistics,
 * route display and navigation.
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
import ReactTestRenderer, {
  act,
} from 'react-test-renderer';

import TripDetailsScreen from
  '../src/screens/TripDetailsScreen';

import type {
  TripHistoryItem,
} from '../src/services/TripHistoryService';

import type {
  LocationSample,
} from '../src/services/TripLocationTracker';

const trip: TripHistoryItem = {
  id: 'trip-001',
  startedAt: '2026-12-03T14:00:00Z',
  endedAt: '2026-12-03T14:30:00Z',
  distanceKm: 15.5,
};

const samples: LocationSample[] = [
  {
    timestamp: 1000,
    latitude: 43.450,
    longitude: -80.490,
    speedMetersPerSecond: 10,
    accuracyMeters: 5,
  },
  {
    timestamp: 2000,
    latitude: 43.451,
    longitude: -80.491,
    speedMetersPerSecond: 20,
    accuracyMeters: 5,
  },
];

describe('TripDetailsScreen', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  function renderDetails(
    props: Partial<
      React.ComponentProps<typeof TripDetailsScreen>
    > = {},
  ) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <TripDetailsScreen
          trip={trip}
          onBack={jest.fn()}
          {...props}
        />,
      );
    });

    return renderer.root;
  }

  function getOutput(): string {
    return JSON.stringify(renderer.toJSON());
  }

  afterEach(() => {
    if (renderer) {
      act(() => {
        renderer.unmount();
      });
    }

    jest.clearAllMocks();
  });

  test('displays the trip details screen', () => {
    const root = renderDetails();

    expect(
      root.findAllByProps({
        testID: 'trip-details-screen',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('displays trip start and end times', () => {
    renderDetails();

    const output = getOutput();

    expect(output).toContain('Start Time');
    expect(output).toContain('End Time');

    expect(output).toContain(
      new Date(trip.startedAt).toLocaleString(),
    );

    expect(output).toContain(
      new Date(trip.endedAt!).toLocaleString(),
    );
  });

  test('displays trip distance', () => {
    renderDetails();

    expect(getOutput()).toContain('15.50 km');
  });

  test('displays trip duration', () => {
    renderDetails();

    expect(getOutput()).toContain('0h 30m');
  });

  test('displays saved status', () => {
    renderDetails();

    expect(getOutput()).toContain('Save Status');
    expect(getOutput()).toContain('Saved');
  });

  test('displays average recorded speed', () => {
    renderDetails({ samples });

    expect(getOutput()).toContain('54.0 km/h');
  });

  test('displays maximum recorded speed', () => {
    renderDetails({ samples });

    expect(getOutput()).toContain('72.0 km/h');
  });

  test('displays the recorded GPS route', () => {
    const root = renderDetails({ samples });

    expect(
      root.findAllByProps({
        testID: 'trip-route',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('handles unavailable GPS data', () => {
    renderDetails({ samples: [] });

    expect(getOutput()).toContain(
      'Not enough GPS data to display a route.',
    );

    expect(getOutput()).toContain(
      'No GPS measurements available.',
    );
  });

  test('displays GPS loading state', () => {
    renderDetails({
      isLoadingSamples: true,
    });

    expect(getOutput()).toContain(
      'Loading GPS route...',
    );
  });

  test('displays GPS retrieval error', () => {
    renderDetails({
      samplesError: 'Unable to retrieve GPS data.',
    });

    expect(getOutput()).toContain(
      'Unable to retrieve GPS data.',
    );
  });

  test('calls retry when retry button is pressed', () => {
    const onRetrySamples = jest.fn();

    const root = renderDetails({
      samplesError: 'Unable to retrieve GPS data.',
      onRetrySamples,
    });

    const retryButton = root.findAllByProps({
      testID: 'retry-trip-samples',
    })[0];

    act(() => {
      retryButton.props.onPress();
    });

    expect(onRetrySamples).toHaveBeenCalledTimes(1);
  });

  test('calls back navigation handler', () => {
    const onBack = jest.fn();

    const root = renderDetails({ onBack });

    const backButton = root.findAllByProps({
      testID: 'back-to-history',
    })[0];

    act(() => {
      backButton.props.onPress();
    });

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test('handles unavailable end time', () => {
    renderDetails({
      trip: {
        ...trip,
        endedAt: null,
      },
    });

    expect(getOutput()).toContain('Unavailable');
    expect(getOutput()).toContain('Incomplete');
  });

    test('calculates distance when saved distance is missing', () => {
    renderDetails({
      trip: {
        ...trip,
        distanceKm: null,
      },
      samples,
    });

    expect(getOutput()).toContain('0.14 km');
  });

  test('handles missing distance and GPS samples', () => {
    renderDetails({
      trip: {
        ...trip,
        distanceKm: null,
      },
      samples: [],
    });

    expect(getOutput()).toContain('Unavailable');
  });

  test('hides route while GPS samples are loading', () => {
    const root = renderDetails({
      samples,
      isLoadingSamples: true,
    });

    expect(
      root.findAllByProps({
        testID: 'trip-route',
      }),
    ).toHaveLength(0);
  });

  test('hides route when GPS retrieval fails', () => {
    const root = renderDetails({
      samples,
      samplesError: 'GPS retrieval failed.',
    });

    expect(
      root.findAllByProps({
        testID: 'trip-route',
      }),
    ).toHaveLength(0);
  });

});

