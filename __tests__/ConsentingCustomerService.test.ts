
/**
 * File Name: ConsentingCustomerService.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US12 / AB#57
 * Task: AB#71
 *
 * Unit tests for secure RPC-based customer retrieval.
 */

import { supabase } from '../src/supabase';

import {
  getConsentingCustomers,
} from '../src/services/ConsentingCustomerService';

jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
    },
    rpc: jest.fn(),
  },
}));

const mockGetUser = supabase.auth.getUser as jest.Mock;
const mockRpc = supabase.rpc as jest.Mock;

const adminProfile = {
  id: 'admin-1',
  role: 'InsuranceAdministrator',
  company_id: 'company-1',
};

const customer = {
  driver_id: 'driver-1',
  full_name: 'Alex Morgan',
  email: 'alex@example.com',
  granted_at: '2026-11-25T10:00:00Z',
  scope: 'scores_and_trips',
};

function mockProfile(
  data: unknown = adminProfile,
  error: unknown = null,
) {
  mockRpc.mockResolvedValueOnce({
    data,
    error,
  });
}

function mockCustomers(
  data: unknown = [customer],
  error: unknown = null,
) {
  mockRpc.mockResolvedValueOnce({
    data,
    error,
  });
}

describe('ConsentingCustomerService', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'admin-1',
        },
      },
      error: null,
    });
  });

  // TC01: Authorized customer retrieval.
  test('returns authorized consenting customers', async () => {
    mockProfile();
    mockCustomers();

    const result = await getConsentingCustomers();

    expect(result).toEqual([
      {
        driverId: 'driver-1',
        fullName: 'Alex Morgan',
        email: 'alex@example.com',
        grantedAt: '2026-11-25T10:00:00Z',
        scope: 'scores_and_trips',
      },
    ]);
  });

  // TC02: Uses the secure customer RPC.
  test('calls the correct secure RPC functions', async () => {
    mockProfile();
    mockCustomers();

    await getConsentingCustomers();

    expect(mockRpc).toHaveBeenNthCalledWith(
      1,
      'get_current_user_profile',
    );

    expect(mockRpc).toHaveBeenNthCalledWith(
      2,
      'get_consenting_customers',
    );

    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  // TC03: No client-supplied insurer ID.
  test('does not pass a client supplied company ID', async () => {
    mockProfile();
    mockCustomers();

    await getConsentingCustomers();

    expect(mockRpc.mock.calls[1]).toEqual([
      'get_consenting_customers',
    ]);
  });

  // TC04: Authentication is required.
  test('rejects unauthenticated users', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: null,
      },
      error: null,
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Authentication required.');

    expect(mockRpc).not.toHaveBeenCalled();
  });

  // TC05: Drivers cannot retrieve customer lists.
  test('rejects users with the Driver role', async () => {
    mockProfile({
      ...adminProfile,
      role: 'Driver',
      company_id: null,
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Administrator access required.');

    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  // TC06: Administrators require an assigned company.
  test('rejects administrators without a company', async () => {
    mockProfile({
      ...adminProfile,
      company_id: null,
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('No insurance company assigned.');

    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  // TC07: Empty customer list.
  test('returns an empty list when no customers are returned', async () => {
    mockProfile();
    mockCustomers([]);

    const result = await getConsentingCustomers();

    expect(result).toEqual([]);
  });

  // TC08: Duplicate customers are removed.
  test('removes duplicate driver IDs', async () => {
    mockProfile();

    mockCustomers([
      customer,
      {
        ...customer,
        granted_at: '2026-11-24T10:00:00Z',
      },
    ]);

    const result = await getConsentingCustomers();

    expect(result).toHaveLength(1);
    expect(result[0].driverId).toBe('driver-1');
  });

  // TC09: Profile retrieval failure.
  test('handles profile retrieval errors', async () => {
    mockProfile(null, {
      message: 'Database error',
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Unable to retrieve user profile.');

    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  // TC10: Customer RPC failure.
  test('handles customer retrieval errors', async () => {
    mockProfile();

    mockCustomers(null, {
      message: 'Database error',
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow(
      'Unable to retrieve consenting customers.',
    );
  });

  // TC11: Server-side authorization failure.
  test('handles database access denial', async () => {
    mockProfile();

    mockCustomers(null, {
      code: '42501',
      message: 'Access denied',
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow(
      'Unable to retrieve consenting customers.',
    );
  });

  // TC12: Alphabetical sorting.
  test('sorts customers alphabetically', async () => {
    mockProfile();

    mockCustomers([
      {
        ...customer,
        driver_id: 'driver-2',
        full_name: 'Zara Smith',
        email: 'zara@example.com',
      },
      customer,
    ]);

    const result = await getConsentingCustomers();

    expect(result[0].fullName).toBe('Alex Morgan');
    expect(result[1].fullName).toBe('Zara Smith');
  });

  // TC13: Unsupported consent scope.
  test('rejects unsupported consent scopes', async () => {
    mockProfile();

    mockCustomers([
      {
        ...customer,
        scope: 'unsupported_scope',
      },
    ]);

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Invalid customer response.');
  });

  // TC14: Invalid RPC response.
  test('rejects a response that is not an array', async () => {
    mockProfile();

    mockCustomers({
      customer,
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Invalid customer response.');
  });

  // TC15: Missing customer identifier.
  test('rejects customers without a driver ID', async () => {
    mockProfile();

    mockCustomers([
      {
        ...customer,
        driver_id: null,
      },
    ]);

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Invalid customer response.');
  });

  // TC31: Missing customer name.
  test('handles missing customer names', async () => {
    mockProfile();

    mockCustomers([
      {
        ...customer,
        full_name: null,
      },
    ]);

    const result = await getConsentingCustomers();

    expect(result[0].fullName).toBe('Unknown Customer');
  });

  // TC32: Missing customer email.
  test('handles missing customer emails', async () => {
    mockProfile();

    mockCustomers([
      {
        ...customer,
        email: null,
      },
    ]);

    const result = await getConsentingCustomers();

    expect(result[0].email).toBeNull();
  });

  // TC33: Missing consent date.
  test('rejects customers without a consent date', async () => {
    mockProfile();

    mockCustomers([
      {
        ...customer,
        granted_at: null,
      },
    ]);

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Invalid customer response.');
  });

  // TC34: Returned profile belongs to another user.
  test('rejects a mismatched user profile', async () => {
    mockProfile({
      ...adminProfile,
      id: 'another-admin',
    });

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Unable to retrieve user profile.');

    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  // TC35: Null customer response.
  test('rejects a null customer response', async () => {
    mockProfile();
    mockCustomers(null);

    await expect(
      getConsentingCustomers(),
    ).rejects.toThrow('Invalid customer response.');
  });
});
