import React from 'react';

import ReactTestRenderer, {
  act,
} from 'react-test-renderer';

import InsurerCustomerDetailsScreen
  from '../src/screens/InsurerCustomerDetailsScreen';

import {
  getInsurerCustomerDetails,
} from '../src/services/InsurerCustomerService';

jest.mock(
  '../src/services/InsurerCustomerService',
  () => ({
    getInsurerCustomerDetails: jest.fn(),
  }),
);

const mockGetDetails =
  getInsurerCustomerDetails as jest.Mock;

const customer = {
  full_name: 'Test Driver',
  email: 'driver@example.com',
};

function createTrip(score: number | null) {
  return {
    start_time: '2026-12-01T10:00:00Z',
    end_time: '2026-12-01T10:30:00Z',
    distance_km: 15.5,
    duration_seconds: 1800,
    driving_score: score,
  };
}

describe('US13 - Customer Driving Information', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  beforeEach(() => {
    jest.resetAllMocks();
  });

  afterEach(async () => {
    if (renderer) {
      await act(async () => {
        renderer.unmount();
      });
    }
  });

  async function renderScreen() {
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <InsurerCustomerDetailsScreen
          driverId="driver-123"
        />,
      );
    });

    return renderer.root;
  }

  function getOutput(): string {
    return JSON.stringify(renderer.toJSON());
  }

  test('displays authorized customer information', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [],
    });

    await renderScreen();

    expect(getOutput()).toContain('Test Driver');

    expect(getOutput()).toContain(
      'driver@example.com',
    );
  });

  test('displays individual trip scores', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [
        createTrip(90),
        createTrip(80),
      ],
    });

    const root = await renderScreen();

    expect(
      root.findAllByProps({
        testID: 'customer-trip-score-0',
      }).length,
    ).toBeGreaterThan(0);

    expect(
      root.findAllByProps({
        testID: 'customer-trip-score-1',
      }).length,
    ).toBeGreaterThan(0);

    expect(
      root.findAllByProps({
        testID: 'customer-trip-score-0',
      })[0].props.children,
    ).toEqual([90, '/100']);

    expect(
      root.findAllByProps({
        testID: 'customer-trip-score-1',
      })[0].props.children,
    ).toEqual([80, '/100']);
  });

  test('calculates the average driving score', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [
        createTrip(90),
        createTrip(80),
        createTrip(70),
      ],
    });

    const root = await renderScreen();

    const score = root.findAllByProps({
      testID: 'customer-average-score',
    })[0];

    expect(score.props.children).toBe(80);
  });

  test('excludes unavailable scores from the average', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [
        createTrip(90),
        createTrip(null),
        createTrip(70),
      ],
    });

    const root = await renderScreen();

    const score = root.findAllByProps({
      testID: 'customer-average-score',
    })[0];

    expect(score.props.children).toBe(80);

    expect(getOutput()).toContain('Unavailable');
  });

  test('recognizes zero as a valid score', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [createTrip(0)],
    });

    const root = await renderScreen();

    const score = root.findAllByProps({
      testID: 'customer-average-score',
    })[0];

    expect(score.props.children).toBe(0);
  });

  test('shows unavailable when no trips are scored', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [
        createTrip(null),
        createTrip(null),
      ],
    });

    const root = await renderScreen();

    expect(
      root.findAllByProps({
        testID: 'customer-score-unavailable',
      }).length,
    ).toBeGreaterThan(0);

    expect(
      root.findAllByProps({
        testID: 'customer-average-score',
      }).length,
    ).toBe(0);
  });

  test('shows an empty trip history', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [],
    });

    await renderScreen();

    expect(getOutput()).toContain(
      'No trips available.',
    );
  });

  test('displays short trip durations in seconds', async () => {
    mockGetDetails.mockResolvedValue({
      customer,
      trips: [
        {
          ...createTrip(null),
          duration_seconds: 7,
        },
      ],
    });

    await renderScreen();

    expect(getOutput()).toContain('7s');
  });

  test('handles revoked consent without exposing customer information', async () => {
    mockGetDetails.mockRejectedValue(
      new Error(
        'Access denied. The customer may not have active consent.',
      ),
    );

    await renderScreen();

    expect(getOutput()).toContain(
      'Access denied. The customer may not have active consent.',
    );

    expect(getOutput()).not.toContain(
      'Test Driver',
    );
  });

  test('allows retrying after a failed request', async () => {
    mockGetDetails
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      )
      .mockResolvedValueOnce({
        customer,
        trips: [],
      });

    const root = await renderScreen();

    const retryButton = root.findAllByProps({
      testID: 'retry-customer-details',
    })[0];

    await act(async () => {
      retryButton.props.onPress();
    });

    expect(getOutput()).toContain('Test Driver');

    expect(mockGetDetails)
      .toHaveBeenCalledTimes(2);
  });
});