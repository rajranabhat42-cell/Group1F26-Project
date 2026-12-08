/**
 * File Name: DriverDashboard.test.tsx
 * Project: Mobile Driver Analytics System
 * User Story: US07 / AB#46
 * Description: Tests the driver trip history interface.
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

import DriverDashboard from '../src/screens/DriverDashboard';

import type {
  TripHistoryItem,
} from '../src/services/TripHistoryService';

const olderTrip: TripHistoryItem = {
  id: 'trip-001',
  startedAt: '2026-12-01T14:00:00Z',
  endedAt: '2026-12-01T14:30:00Z',
  distanceKm: 10.5,
};

const newerTrip: TripHistoryItem = {
  id: 'trip-002',
  startedAt: '2026-12-03T14:00:00Z',
  endedAt: '2026-12-03T14:45:00Z',
  distanceKm: 20.5,
};

describe('DriverDashboard', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  function renderDashboard(
    props: React.ComponentProps<typeof DriverDashboard> = {},
  ) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <DriverDashboard {...props} />,
      );
    });

    return renderer.root;
  }

  afterEach(() => {
    if (renderer) {
      act(() => {
        renderer.unmount();
      });
    }

    jest.clearAllMocks();
  });

  test('displays the driver dashboard', () => {
    const root = renderDashboard();

    expect(
      root.findAllByProps({
        testID: 'driver-dashboard',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('displays empty trip history', () => {
    const root = renderDashboard({
      trips: [],
    });

    expect(
      root.findAllByProps({
        testID: 'trip-history-empty',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('displays loading state', () => {
    const root = renderDashboard({
      isLoadingTrips: true,
    });

    expect(
      root.findAllByProps({
        testID: 'trip-history-loading',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('displays retrieval error', () => {
    const root = renderDashboard({
      tripHistoryError: 'Unable to load trips.',
    });

    expect(
      root.findAllByProps({
        testID: 'trip-history-error',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('calls retry when retry button is pressed', () => {
    const onRetryTrips = jest.fn();

    const root = renderDashboard({
      tripHistoryError: 'Unable to load trips.',
      onRetryTrips,
    });

    const retryButton = root.findAllByProps({
      testID: 'retry-trip-history',
    })[0];

    act(() => {
      retryButton.props.onPress();
    });

    expect(onRetryTrips).toHaveBeenCalledTimes(1);
  });

  test('displays saved trips', () => {
    const root = renderDashboard({
      trips: [olderTrip, newerTrip],
    });

    expect(
      root.findAllByProps({
        testID: 'trip-trip-001',
      }).length,
    ).toBeGreaterThan(0);

    expect(
      root.findAllByProps({
        testID: 'trip-trip-002',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('displays newest trips first', () => {
    const root = renderDashboard({
      trips: [olderTrip, newerTrip],
    });

    const tripCards = root.findAll(
      node =>
        typeof node.props.testID === 'string' &&
        /^trip-trip-\d+$/.test(node.props.testID) &&
        typeof node.props.onPress === 'function',
    );

    expect(tripCards[0].props.testID)
      .toBe('trip-trip-002');
  });

  test('displays distance and duration', () => {
    renderDashboard({
      trips: [newerTrip],
    });

    const output = JSON.stringify(renderer.toJSON());

    expect(output).toContain('20.50 km');
    expect(output).toContain('0h 45m');
  });

  test('displays saved status', () => {
    renderDashboard({
      trips: [newerTrip],
    });

    const output = JSON.stringify(renderer.toJSON());

    expect(output).toContain('Save Status:');
    expect(output).toContain('Saved');
  });

  test('calls trip selection handler', () => {
    const onSelectTrip = jest.fn();

    const root = renderDashboard({
      trips: [newerTrip],
      onSelectTrip,
    });

    const tripCard = root.findAllByProps({
      testID: 'trip-trip-002',
    })[0];

    act(() => {
      tripCard.props.onPress();
    });

    expect(onSelectTrip)
      .toHaveBeenCalledWith(newerTrip);
  });

  test('preserves existing start trip functionality', () => {
    const onStartTrip = jest.fn();

    const root = renderDashboard({
      onStartTrip,
    });

    const startButton = root.findAllByProps({
      testID: 'start-trip-button',
    })[0];

    act(() => {
      startButton.props.onPress();
    });

    expect(onStartTrip).toHaveBeenCalledTimes(1);
  });
});