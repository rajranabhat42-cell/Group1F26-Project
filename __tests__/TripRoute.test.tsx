/**
 * File Name: TripRoute.test.tsx
 * Project: Mobile Driver Analytics System
 * User Story: US07 / AB#46
 * Description: Tests GPS route visualization.
 */

import React from 'react';
import ReactTestRenderer, {
  act,
} from 'react-test-renderer';

import TripRoute from '../src/components/TripRoute';

import type {
  LocationSample,
} from '../src/services/TripLocationTracker';

function createSample(
  timestamp: number,
  latitude: number,
  longitude: number,
): LocationSample {
  return {
    timestamp,
    latitude,
    longitude,
    speedMetersPerSecond: 10,
    accuracyMeters: 5,
  };
}

const samples = [
  createSample(1000, 43.450, -80.490),
  createSample(2000, 43.451, -80.491),
  createSample(3000, 43.452, -80.492),
];

describe('TripRoute', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  function renderRoute(
    routeSamples: LocationSample[] = [],
  ) {
    act(() => {
      renderer = ReactTestRenderer.create(
        <TripRoute samples={routeSamples} />,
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
  });

  test('handles empty GPS samples', () => {
    renderRoute([]);

    expect(getOutput()).toContain(
      'Not enough GPS data to display a route.',
    );
  });

  test('handles a single GPS point', () => {
    renderRoute([samples[0]]);

    expect(getOutput()).toContain(
      'Not enough GPS data to display a route.',
    );
  });

  test('displays a route with valid GPS points', () => {
    const root = renderRoute(samples);

    expect(
      root.findAllByProps({
        testID: 'trip-route',
      }).length,
    ).toBeGreaterThan(0);
  });

  test('displays the recorded GPS point count', () => {
    renderRoute(samples);

    expect(getOutput()).toContain(
      'GPS points recorded',
    );

    expect(getOutput()).toContain('"3"');
  });

  test('displays start and end labels', () => {
    renderRoute(samples);

    expect(getOutput()).toContain('Start');
    expect(getOutput()).toContain('End');
  });

  test('ignores invalid latitude values', () => {
    renderRoute([
      createSample(1000, 100, -80),
      createSample(2000, 43, -80),
    ]);

    expect(getOutput()).toContain(
      'Not enough GPS data to display a route.',
    );
  });

  test('ignores invalid longitude values', () => {
    renderRoute([
      createSample(1000, 43, 200),
      createSample(2000, 43, -80),
    ]);

    expect(getOutput()).toContain(
      'Not enough GPS data to display a route.',
    );
  });

  test('ignores invalid timestamps', () => {
    renderRoute([
      createSample(NaN, 43, -80),
      createSample(2000, 43, -80),
    ]);

    expect(getOutput()).toContain(
      'Not enough GPS data to display a route.',
    );
  });

  test('handles stationary GPS coordinates', () => {
    const root = renderRoute([
      createSample(1000, 43, -80),
      createSample(2000, 43, -80),
    ]);

    expect(
      root.findAllByProps({
        testID: 'trip-route',
      }).length,
    ).toBeGreaterThan(0);

    expect(getOutput()).not.toContain('NaN');
    expect(getOutput()).not.toContain('Infinity');
  });

  test('renders out-of-order samples consistently', () => {
    renderRoute(samples);

    const orderedOutput = getOutput();

    act(() => {
      renderer.update(
        <TripRoute
          samples={[
            samples[2],
            samples[0],
            samples[1],
          ]}
        />,
      );
    });

    expect(getOutput()).toBe(orderedOutput);
  });

  test('does not modify the original samples', () => {
    const unorderedSamples = [
      samples[2],
      samples[0],
      samples[1],
    ];

    const original = [...unorderedSamples];

    renderRoute(unorderedSamples);

    expect(unorderedSamples).toEqual(original);
  });


  test('disables all map gestures', () => {
    const root = renderRoute(samples);

    const map = root.findByProps({
      testID: 'trip-street-map',
    });

    expect(map.props.dragPan).toBe(false);
    expect(map.props.touchZoom).toBe(false);
    expect(map.props.doubleTapZoom).toBe(false);
    expect(map.props.doubleTapHoldZoom).toBe(false);
    expect(map.props.touchRotate).toBe(false);
    expect(map.props.touchPitch).toBe(false);
  });

  test('uses the OpenFreeMap street style', () => {
    const root = renderRoute(samples);

    const map = root.findByProps({
      testID: 'trip-street-map',
    });

    expect(map.props.mapStyle).toBe(
      'https://tiles.openfreemap.org/styles/liberty',
    );
  });

  test('renders GPS coordinates in geographic order', () => {
    const root = renderRoute(samples);

    const route = root.findByProps({
      id: 'trip-route-source',
    });

    expect(route.props.data.geometry).toEqual({
      type: 'LineString',
      coordinates: [
        [-80.490, 43.450],
        [-80.491, 43.451],
        [-80.492, 43.452],
      ],
    });
  });

  test('preserves start and end marker colours', () => {
    const root = renderRoute(samples);

    const start = root.findByProps({
      id: 'trip-start-marker',
    });

    const end = root.findByProps({
      id: 'trip-end-marker',
    });

    expect(start.props.paint['circle-color']).toBe(
      '#14233D',
    );

    expect(end.props.paint['circle-color']).toBe(
      '#FF6B20',
    );
  });

  test('places markers at the route endpoints', () => {
    const root = renderRoute(samples);

    const start = root.findByProps({
      id: 'trip-start-source',
    });

    const end = root.findByProps({
      id: 'trip-end-source',
    });

    expect(start.props.data.geometry.coordinates).toEqual(
      [-80.490, 43.450],
    );

    expect(end.props.data.geometry.coordinates).toEqual(
      [-80.492, 43.452],
    );
  });
});