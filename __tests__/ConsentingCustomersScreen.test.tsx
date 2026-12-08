/**
 * File Name: ConsentingCustomersScreen.test.tsx
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Stories: US12, US13
 * Task: AB#71
 *
 * Adapted for the integrated application's
 * existing React Test Renderer framework.
 */

import React from 'react';

import ReactTestRenderer, {
  act,
} from 'react-test-renderer';

import ConsentingCustomersScreen
  from '../src/screens/ConsentingCustomersScreen';

import {
  getConsentingCustomers,
  type ConsentingCustomer,
} from '../src/services/ConsentingCustomerService';

jest.mock(
  '../src/services/ConsentingCustomerService',
  () => ({
    getConsentingCustomers: jest.fn(),
  }),
);

const mockGetCustomers =
  getConsentingCustomers as jest.Mock;

const customerOne: ConsentingCustomer = {
  driverId: 'driver-1',
  fullName: 'Alex Morgan',
  email: 'alex@example.com',
  grantedAt: '2026-11-25T10:00:00Z',
  scope: 'Driving data',
};

const customerTwo: ConsentingCustomer = {
  driverId: 'driver-2',
  fullName: 'Jordan Smith',
  email: 'jordan@example.com',
  grantedAt: '2026-11-26T10:00:00Z',
  scope: 'Trip statistics',
};

describe('ConsentingCustomersScreen', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  beforeEach(() => {
    jest.resetAllMocks();

    mockGetCustomers.mockResolvedValue([
      customerOne,
      customerTwo,
    ]);
  });

  afterEach(async () => {
    if (renderer) {
      await act(async () => {
        renderer.unmount();
      });
    }
  });

  async function renderScreen(
    props: React.ComponentProps<
      typeof ConsentingCustomersScreen
    > = {},
  ) {
    await act(async () => {
      renderer = ReactTestRenderer.create(
        <ConsentingCustomersScreen {...props} />,
      );
    });

    return renderer.root;
  }

  function getOutput(): string {
    return JSON.stringify(renderer.toJSON());
  }

  function findByTestId(testID: string) {
    return renderer.root.findAllByProps({
      testID,
    });
  }

  async function pressButton(testID: string) {
    const button = findByTestId(testID).find(
      node =>
        typeof node.props.onPress === 'function',
    );

    if (!button) {
      throw new Error(
        `Button not found: ${testID}`,
      );
    }

    await act(async () => {
      button.props.onPress();
    });
  }

  // TC16
  test('renders the screen title', async () => {
    await renderScreen();

    expect(getOutput()).toContain(
      'Consenting Customers',
    );
  });

  // TC17
  test('displays consenting customer names', async () => {
    await renderScreen();

    expect(getOutput()).toContain('Alex Morgan');
    expect(getOutput()).toContain('Jordan Smith');
  });

  // TC18
  test('displays customer email addresses', async () => {
    await renderScreen();

    expect(getOutput()).toContain(
      'alex@example.com',
    );

    expect(getOutput()).toContain(
      'jordan@example.com',
    );
  });

  // TC19
  test('displays consent scope', async () => {
    await renderScreen();

    expect(getOutput()).toContain('Driving data');

    expect(getOutput()).toContain(
      'Trip statistics',
    );
  });

  // TC20
  test('displays the correct customer count', async () => {
    await renderScreen();

    expect(
      findByTestId('customer-count')[0]
        .props.children,
    ).toBe(2);
  });

  // TC21
  test('displays loading state while retrieving customers', async () => {
    let resolveCustomers!: (
      customers: ConsentingCustomer[],
    ) => void;

    mockGetCustomers.mockReturnValueOnce(
      new Promise<ConsentingCustomer[]>(resolve => {
        resolveCustomers = resolve;
      }),
    );

    await renderScreen();

    expect(
      findByTestId('customers-loading').length,
    ).toBeGreaterThan(0);

    await act(async () => {
      resolveCustomers([customerOne]);
    });

    expect(
      findByTestId('customers-loading').length,
    ).toBe(0);

    expect(getOutput()).toContain('Alex Morgan');
  });

  // TC22
  test('displays an empty state when no customers exist', async () => {
    mockGetCustomers.mockResolvedValueOnce([]);

    await renderScreen();

    expect(
      findByTestId('customers-empty').length,
    ).toBeGreaterThan(0);

    expect(getOutput()).toContain(
      'No Consenting Customers',
    );
  });

  // TC23
  test('displays an error when retrieval fails', async () => {
    mockGetCustomers.mockRejectedValueOnce(
      new Error(
        'Unable to retrieve customer consents.',
      ),
    );

    await renderScreen();

    expect(
      findByTestId('customers-error').length,
    ).toBeGreaterThan(0);

    expect(getOutput()).toContain(
      'Unable to retrieve customer consents.',
    );
  });

  // TC24
  test('retries retrieval after an error', async () => {
    mockGetCustomers
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      )
      .mockResolvedValueOnce([customerOne]);

    await renderScreen();

    await pressButton('retry-customers');

    expect(getOutput()).toContain('Alex Morgan');

    expect(
      findByTestId('customers-error').length,
    ).toBe(0);

    expect(mockGetCustomers)
      .toHaveBeenCalledTimes(2);
  });

  // TC25
  test('refreshes the customer list', async () => {
    mockGetCustomers
      .mockResolvedValueOnce([customerOne])
      .mockResolvedValueOnce([
        customerOne,
        customerTwo,
      ]);

    await renderScreen();

    await pressButton('refresh-customers');

    expect(getOutput()).toContain('Jordan Smith');

    expect(mockGetCustomers)
      .toHaveBeenCalledTimes(2);
  });

  // TC26
  test('removes customers no longer returned by the service', async () => {
    mockGetCustomers
      .mockResolvedValueOnce([
        customerOne,
        customerTwo,
      ])
      .mockResolvedValueOnce([customerOne]);

    await renderScreen();

    expect(getOutput()).toContain('Jordan Smith');

    await pressButton('refresh-customers');

    expect(getOutput()).not.toContain(
      'Jordan Smith',
    );

    expect(
      findByTestId('customer-count')[0]
        .props.children,
    ).toBe(1);

    expect(getOutput()).toContain('Alex Morgan');
  });

  // TC27
  test('handles missing customer email', async () => {
    mockGetCustomers.mockResolvedValueOnce([
      {
        ...customerOne,
        email: null,
      },
    ]);

    await renderScreen();

    expect(getOutput()).toContain(
      'Email unavailable',
    );
  });

  // TC28
  test('handles invalid consent dates', async () => {
    mockGetCustomers.mockResolvedValueOnce([
      {
        ...customerOne,
        grantedAt: 'invalid-date',
      },
    ]);

    await renderScreen();

    expect(getOutput()).toContain('Unavailable');
  });

  // TC29
  test('displays administrator access errors', async () => {
    mockGetCustomers.mockRejectedValueOnce(
      new Error(
        'Administrator access required.',
      ),
    );

    await renderScreen();

    expect(getOutput()).toContain(
      'Administrator access required.',
    );

    expect(
      findByTestId(
        'consenting-customers-list',
      ).length,
    ).toBe(0);
  });

  // TC30
  test('clears previous customer information after a failed refresh', async () => {
    mockGetCustomers
      .mockResolvedValueOnce([customerOne])
      .mockRejectedValueOnce(
        new Error(
          'Unable to retrieve customers.',
        ),
      );

    await renderScreen();

    expect(getOutput()).toContain('Alex Morgan');

    await pressButton('refresh-customers');

    expect(
      findByTestId('customers-error').length,
    ).toBeGreaterThan(0);

    expect(getOutput()).not.toContain(
      'Alex Morgan',
    );
  });

  // US13 navigation integration.
  test('opens the selected customer driving information', async () => {
    const onSelectCustomer = jest.fn();

    await renderScreen({
      onSelectCustomer,
    });

    await pressButton('customer-driver-1');

    expect(onSelectCustomer)
      .toHaveBeenCalledTimes(1);

    expect(onSelectCustomer)
      .toHaveBeenCalledWith('driver-1');
  });

    test('filters customers by name', async () => {
    await renderScreen();

    const search =
      findByTestId('customer-search')[0];

    await act(async () => {
      search.props.onChangeText('alex');
    });

    expect(getOutput()).toContain(
      'Alex Morgan',
    );

    expect(getOutput()).not.toContain(
      'Jordan Smith',
    );

    expect(
      findByTestId('customer-count')[0]
        .props.children,
    ).toBe(2);
  });

  test('filters customers by email', async () => {
    await renderScreen();

    const search =
      findByTestId('customer-search')[0];

    await act(async () => {
      search.props.onChangeText(
        'JORDAN@EXAMPLE.COM',
      );
    });

    expect(getOutput()).toContain(
      'Jordan Smith',
    );

    expect(getOutput()).not.toContain(
      'Alex Morgan',
    );
  });

  test('shows an empty search state and clears the query', async () => {
    await renderScreen();

    const search =
      findByTestId('customer-search')[0];

    await act(async () => {
      search.props.onChangeText(
        'nonexistent-customer',
      );
    });

    expect(
      findByTestId(
        'customer-search-empty',
      ).length,
    ).toBeGreaterThan(0);

    await pressButton(
      'reset-customer-search',
    );

    expect(getOutput()).toContain(
      'Alex Morgan',
    );

    expect(getOutput()).toContain(
      'Jordan Smith',
    );
  });

  test('displays readable consent scope', async () => {
    mockGetCustomers.mockResolvedValueOnce([
      {
        ...customerOne,
        scope: 'scores_and_trips',
      },
    ]);

    await renderScreen();

    expect(getOutput()).toContain(
      'Scores and trips',
    );

    expect(getOutput()).not.toContain(
      '"children":["scores_and_trips"]',
    );
  });
});