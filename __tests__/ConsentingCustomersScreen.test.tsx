
/**
 * File Name: ConsentingCustomersScreen.test.tsx
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US12 / AB#57
 * Task: AB#71
 */

import React from 'react';

import {
  render,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react-native';

import ConsentingCustomersScreen from
  '../src/screens/ConsentingCustomersScreen';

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
  beforeEach(() => {
    jest.resetAllMocks();

    mockGetCustomers.mockResolvedValue([
      customerOne,
      customerTwo,
    ]);
  });

  // TC16: Screen title is displayed.
  test('renders the screen title', async () => {
    const { getByText, findByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      getByText('Consenting Customers'),
    ).toBeTruthy();

    await findByText('Alex Morgan');
  });

  // TC17: Customer names are displayed.
  test('displays consenting customer names', async () => {
    const { findByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByText('Alex Morgan'),
    ).toBeTruthy();

    expect(
      await findByText('Jordan Smith'),
    ).toBeTruthy();
  });

  // TC18: Customer emails are displayed.
  test('displays customer email addresses', async () => {
    const { findByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByText('alex@example.com'),
    ).toBeTruthy();

    expect(
      await findByText('jordan@example.com'),
    ).toBeTruthy();
  });

  // TC19: Consent scope is displayed.
  test('displays consent scope', async () => {
    const { findByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByText('Driving data'),
    ).toBeTruthy();

    expect(
      await findByText('Trip statistics'),
    ).toBeTruthy();
  });

  // TC20: Customer count is correct.
  test('displays the correct customer count', async () => {
    const { getByTestId, findByText } = render(
      <ConsentingCustomersScreen />,
    );

    await findByText('Alex Morgan');

    expect(
      getByTestId('customer-count').props.children,
    ).toBe(2);
  });

  // TC21: Loading indicator is displayed.
  test('displays loading state while retrieving customers', async () => {
    let resolveCustomers!: (
      customers: ConsentingCustomer[],
    ) => void;

    mockGetCustomers.mockReturnValueOnce(
      new Promise<ConsentingCustomer[]>(resolve => {
        resolveCustomers = resolve;
      }),
    );

    const { getByTestId, queryByTestId } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      getByTestId('customers-loading'),
    ).toBeTruthy();

    await act(async () => {
      resolveCustomers([customerOne]);
    });

    expect(
      queryByTestId('customers-loading'),
    ).toBeNull();
  });

  // TC22: Empty state is displayed.
  test('displays an empty state when no customers exist', async () => {
    mockGetCustomers.mockResolvedValueOnce([]);

    const { findByTestId, getByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByTestId('customers-empty'),
    ).toBeTruthy();

    expect(
      getByText('No Consenting Customers'),
    ).toBeTruthy();
  });

  // TC23: Retrieval errors are displayed.
  test('displays an error when retrieval fails', async () => {
    mockGetCustomers.mockRejectedValueOnce(
      new Error('Unable to retrieve customer consents.'),
    );

    const { findByTestId, getByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByTestId('customers-error'),
    ).toBeTruthy();

    expect(
      getByText('Unable to retrieve customer consents.'),
    ).toBeTruthy();
  });

  // TC24: Retry successfully retrieves customers.
  test('retries retrieval after an error', async () => {
    mockGetCustomers
      .mockRejectedValueOnce(
        new Error('Database unavailable'),
      )
      .mockResolvedValueOnce([customerOne]);

    const {
      findByTestId,
      findByText,
      queryByTestId,
    } = render(
      <ConsentingCustomersScreen />,
    );

    const retryButton =
      await findByTestId('retry-customers');

    fireEvent.press(retryButton);

    expect(
      await findByText('Alex Morgan'),
    ).toBeTruthy();

    expect(
      queryByTestId('customers-error'),
    ).toBeNull();

    expect(mockGetCustomers).toHaveBeenCalledTimes(2);
  });

  // TC25: Refresh updates the customer list.
  test('refreshes the customer list', async () => {
    mockGetCustomers
      .mockResolvedValueOnce([customerOne])
      .mockResolvedValueOnce([
        customerOne,
        customerTwo,
      ]);

    const {
      findByText,
      getByTestId,
    } = render(
      <ConsentingCustomersScreen />,
    );

    await findByText('Alex Morgan');

    fireEvent.press(
      getByTestId('refresh-customers'),
    );

    expect(
      await findByText('Jordan Smith'),
    ).toBeTruthy();

    expect(mockGetCustomers).toHaveBeenCalledTimes(2);
  });

  // TC26: Customers removed after consent changes
  // are no longer displayed following refresh.
  test('removes customers no longer returned by the service', async () => {
    mockGetCustomers
      .mockResolvedValueOnce([
        customerOne,
        customerTwo,
      ])
      .mockResolvedValueOnce([customerOne]);

    const {
      findByText,
      queryByText,
      getByTestId,
    } = render(
      <ConsentingCustomersScreen />,
    );

    await findByText('Jordan Smith');

    fireEvent.press(
      getByTestId('refresh-customers'),
    );

    await waitFor(() => {
      expect(
        queryByText('Jordan Smith'),
      ).toBeNull();

      expect(
        getByTestId('customer-count').props.children,
      ).toBe(1);
    });

    expect(
      await findByText('Alex Morgan'),
    ).toBeTruthy();
  });

  // TC27: Missing email is handled.
  test('handles missing customer email', async () => {
    mockGetCustomers.mockResolvedValueOnce([
      {
        ...customerOne,
        email: null,
      },
    ]);

    const { findByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByText('Email unavailable'),
    ).toBeTruthy();
  });

  // TC28: Invalid consent dates are handled.
  test('handles invalid consent dates', async () => {
    mockGetCustomers.mockResolvedValueOnce([
      {
        ...customerOne,
        grantedAt: 'invalid-date',
      },
    ]);

    const { findByText } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByText('Unavailable'),
    ).toBeTruthy();
  });

  // TC29: Unauthorized access errors are displayed.
  test('displays administrator access errors', async () => {
    mockGetCustomers.mockRejectedValueOnce(
      new Error('Administrator access required.'),
    );

    const { findByText, queryByTestId } = render(
      <ConsentingCustomersScreen />,
    );

    expect(
      await findByText('Administrator access required.'),
    ).toBeTruthy();

    expect(
      queryByTestId('consenting-customers-list'),
    ).toBeNull();
  });

  // TC30: Customer information is cleared
  // when refreshing fails.
  test('clears previous customer information after a failed refresh', async () => {
    mockGetCustomers
      .mockResolvedValueOnce([customerOne])
      .mockRejectedValueOnce(
        new Error('Unable to retrieve customers.'),
      );

    const {
      findByText,
      queryByText,
      getByTestId,
      findByTestId,
    } = render(
      <ConsentingCustomersScreen />,
    );

    await findByText('Alex Morgan');

    fireEvent.press(
      getByTestId('refresh-customers'),
    );

    await findByTestId('customers-error');

    expect(
      queryByText('Alex Morgan'),
    ).toBeNull();
  });
});
