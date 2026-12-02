
import { supabase } from '../src/supabase';
import {
  getSharingSettings,
  grantSharingConsent,
  revokeSharingConsent,
} from '../src/services/ConsentService';

// Mock Supabase so tests do not change the real database.
jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn(),
  },
}));

const mockGetUser = supabase.auth.getUser as jest.Mock;
const mockFrom = supabase.from as jest.Mock;

const DRIVER_ID = 'driver-123';
const COMPANY_ID = 'company-456';

describe('ConsentService - US11', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGetUser.mockResolvedValue({
      data: {
        user: { id: DRIVER_ID },
      },
      error: null,
    });
  });

  test('loads insurance companies and active consents', async () => {
    const companies = [
      {
        id: COMPANY_ID,
        company_name: 'Demo Insurance',
      },
    ];

    const consents = [
      {
        id: 'consent-1',
        driver_id: DRIVER_ID,
        company_id: COMPANY_ID,
        status: 'active',
        scope: 'scores_and_trips',
      },
    ];

    const companiesQuery = {
      select: jest.fn().mockReturnThis(),
      order: jest.fn().mockResolvedValue({
        data: companies,
        error: null,
      }),
    };

    const consentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn(),
    };

    consentsQuery.eq
      .mockReturnValueOnce(consentsQuery)
      .mockResolvedValueOnce({
        data: consents,
        error: null,
      });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'insurance_companies') {
        return companiesQuery;
      }

      return consentsQuery;
    });

    const result = await getSharingSettings();

    expect(result.companies).toEqual(companies);
    expect(result.consents).toEqual(consents);

    expect(consentsQuery.eq).toHaveBeenCalledWith(
      'driver_id',
      DRIVER_ID,
    );

    expect(consentsQuery.eq).toHaveBeenCalledWith(
      'status',
      'active',
    );
  });

  test('successfully grants consent', async () => {
    const insert = jest.fn().mockResolvedValue({
      error: null,
    });

    mockFrom.mockReturnValue({ insert });

    await grantSharingConsent(COMPANY_ID);

    expect(mockFrom).toHaveBeenCalledWith(
      'sharing_consents',
    );

    expect(insert).toHaveBeenCalledWith({
      driver_id: DRIVER_ID,
      company_id: COMPANY_ID,
      scope: 'scores_and_trips',
    });
  });

  test('handles an already active consent without duplicating it', async () => {
    const insert = jest.fn().mockResolvedValue({
      error: { code: '23505', message: 'Duplicate' },
    });

    const existingConsentQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: 'existing-consent' },
        error: null,
      }),
    };

    mockFrom
      .mockReturnValueOnce({ insert })
      .mockReturnValueOnce(existingConsentQuery);

    await expect(
      grantSharingConsent(COMPANY_ID),
    ).resolves.toBeUndefined();

    expect(insert).toHaveBeenCalledTimes(1);
    expect(existingConsentQuery.maybeSingle)
      .toHaveBeenCalledTimes(1);
  });

  test('reports a failed consent grant', async () => {
    const databaseError = {
      code: '42501',
      message: 'Permission denied',
    };

    mockFrom.mockReturnValue({
      insert: jest.fn().mockResolvedValue({
        error: databaseError,
      }),
    });

    await expect(
      grantSharingConsent(COMPANY_ID),
    ).rejects.toEqual(databaseError);
  });

  test('successfully revokes consent', async () => {
    const updateQuery = {
      update: jest.fn().mockReturnThis(),
      eq: jest.fn(),
    };

    updateQuery.eq
      .mockReturnValueOnce(updateQuery)
      .mockReturnValueOnce(updateQuery)
      .mockResolvedValueOnce({
        error: null,
      });

    mockFrom.mockReturnValue(updateQuery);

    await revokeSharingConsent(COMPANY_ID);

    expect(updateQuery.update).toHaveBeenCalledWith({
      status: 'revoked',
      revoked_at: expect.any(String),
    });

    expect(updateQuery.eq).toHaveBeenCalledWith(
      'driver_id',
      DRIVER_ID,
    );

    expect(updateQuery.eq).toHaveBeenCalledWith(
      'company_id',
      COMPANY_ID,
    );

    expect(updateQuery.eq).toHaveBeenCalledWith(
      'status',
      'active',
    );
  });

  test('reports a failed consent revocation', async () => {
    const databaseError = {
      code: '42501',
      message: 'Permission denied',
    };

    const updateQuery = {
      update: jest.fn().mockReturnThis(),
      eq: jest.fn(),
    };

    updateQuery.eq
      .mockReturnValueOnce(updateQuery)
      .mockReturnValueOnce(updateQuery)
      .mockResolvedValueOnce({
        error: databaseError,
      });

    mockFrom.mockReturnValue(updateQuery);

    await expect(
      revokeSharingConsent(COMPANY_ID),
    ).rejects.toEqual(databaseError);
  });

  test('rejects consent changes without authentication', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(
      grantSharingConsent(COMPANY_ID),
    ).rejects.toThrow(
      'You must be logged in to manage consent.',
    );

    expect(mockFrom).not.toHaveBeenCalled();
  });
});
