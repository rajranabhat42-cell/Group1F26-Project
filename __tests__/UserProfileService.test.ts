
/**
 * File Name: UserProfileService.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US12 / AB#57
 * Task: AB#71
 *
 * Tests secure RPC-based profile retrieval
 * and role-based authorization.
 */

import { supabase } from '../src/supabase';

import {
  getUserProfile,
} from '../src/services/UserProfileService';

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

const driverProfile = {
  id: 'user-1',
  role: 'Driver',
  company_id: null,
};

const adminProfile = {
  id: 'user-1',
  role: 'InsuranceAdministrator',
  company_id: 'company-1',
};

function mockProfile(
  data: unknown,
  error: unknown = null,
) {
  mockRpc.mockResolvedValueOnce({
    data,
    error,
  });
}

describe('UserProfileService', () => {

  beforeEach(() => {
    jest.resetAllMocks();

    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'user-1',
        },
      },
      error: null,
    });
  });

  // TC36: Retrieve a valid driver profile.
  test('returns a valid driver profile', async () => {
    mockProfile(driverProfile);

    const result = await getUserProfile();

    expect(result).toEqual({
      id: 'user-1',
      role: 'Driver',
      companyId: null,
    });
  });

  // TC37: Retrieve a valid administrator profile.
  test('returns a valid insurance administrator profile', async () => {
    mockProfile(adminProfile);

    const result = await getUserProfile();

    expect(result).toEqual({
      id: 'user-1',
      role: 'InsuranceAdministrator',
      companyId: 'company-1',
    });
  });

  // TC38: Reject unauthenticated users.
  test('rejects unauthenticated users', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: null,
      },
      error: null,
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow('Authentication required.');

    expect(mockRpc).not.toHaveBeenCalled();
  });

  // TC39: Handle authentication errors.
  test('handles authentication errors', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: null,
      },
      error: {
        message: 'Invalid session',
      },
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow('Authentication required.');

    expect(mockRpc).not.toHaveBeenCalled();
  });

  // TC40: Handle missing profiles.
  test('rejects missing user profiles', async () => {
    mockProfile(null);

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'Unable to retrieve user profile.',
    );
  });

  // TC41: Handle database errors.
  test('handles profile retrieval errors', async () => {
    mockProfile(null, {
      message: 'Database unavailable',
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'Unable to retrieve user profile.',
    );
  });

  // TC42: Reject unsupported roles.
  test('rejects unsupported user roles', async () => {
    mockProfile({
      ...driverProfile,
      role: 'UnknownRole',
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow('Unsupported user role.');
  });

  // TC43: Reject administrators without a company.
  test('rejects administrators without an assigned company', async () => {
    mockProfile({
      ...adminProfile,
      company_id: null,
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'No insurance company assigned.',
    );
  });

  // TC44: Verify secure RPC invocation.
  test('calls the secure profile RPC function', async () => {
    mockProfile(driverProfile);

    await getUserProfile();

    expect(mockRpc).toHaveBeenCalledWith(
      'get_current_user_profile',
    );

    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  // TC45: Reject missing role information.
  test('rejects profiles without a valid role', async () => {
    mockProfile({
      ...driverProfile,
      role: null,
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow('Unsupported user role.');
  });

  // TC46: Reject another user's profile.
  test('rejects profiles belonging to another user', async () => {
    mockProfile({
      ...driverProfile,
      id: 'another-user',
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'Unable to retrieve user profile.',
    );
  });

  // TC47: Reject malformed array responses.
  test('rejects array responses', async () => {
    mockProfile([driverProfile]);

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'Unable to retrieve user profile.',
    );
  });

  // TC48: Reject malformed string responses.
  test('rejects string responses', async () => {
    mockProfile('invalid-profile');

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'Unable to retrieve user profile.',
    );
  });

  // TC49: Reject empty administrator company IDs.
  test('rejects administrators with empty company IDs', async () => {
    mockProfile({
      ...adminProfile,
      company_id: '',
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'No insurance company assigned.',
    );
  });

  // TC50: Reject whitespace-only company IDs.
  test('rejects administrators with whitespace company IDs', async () => {
    mockProfile({
      ...adminProfile,
      company_id: '   ',
    });

    await expect(
      getUserProfile(),
    ).rejects.toThrow(
      'No insurance company assigned.',
    );
  });
});
