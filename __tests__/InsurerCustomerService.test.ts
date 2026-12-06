
import { supabase } from '../src/supabase';
import { getInsurerCustomerDetails } from '../src/services/InsurerCustomerService';

jest.mock('../src/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
  },
}));

const mockRpc = supabase.rpc as jest.Mock;

describe('InsurerCustomerService', () => {
  const driverId = 'driver-123';

  const validResponse = {
    customer: {
      full_name: 'Test Driver',
      email: 'driver@example.com',
    },
    trips: [
      {
        start_time: '2026-12-01T10:00:00Z',
        end_time: '2026-12-01T10:30:00Z',
        distance_km: 15.5,
        duration_seconds: 1800,
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('retrieves customer details successfully', async () => {
    mockRpc.mockResolvedValue({
      data: validResponse,
      error: null,
    });

    const result = await getInsurerCustomerDetails(driverId);

    expect(result).toEqual(validResponse);
  });

  test('calls the RPC with the correct driver ID', async () => {
    mockRpc.mockResolvedValue({
      data: validResponse,
      error: null,
    });

    await getInsurerCustomerDetails(driverId);

    expect(mockRpc).toHaveBeenCalledWith(
      'get_insurer_customer_details',
      { p_driver_id: driverId },
    );
  });

  test('rejects an empty driver ID without calling the RPC', async () => {
    await expect(getInsurerCustomerDetails('')).rejects.toThrow(
      'Customer ID is required.',
    );

    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('handles access-denied errors', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message: 'Access denied',
      },
    });

    await expect(
      getInsurerCustomerDetails(driverId),
    ).rejects.toThrow(
      'Access denied. The customer may not have active consent.',
    );
  });

  test('handles other Supabase errors', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: '500',
        message: 'Database error',
      },
    });

    await expect(
      getInsurerCustomerDetails(driverId),
    ).rejects.toThrow('Database error');
  });

  test('rejects an invalid response', async () => {
    mockRpc.mockResolvedValue({
      data: {
        customer: null,
        trips: [],
      },
      error: null,
    });

    await expect(
      getInsurerCustomerDetails(driverId),
    ).rejects.toThrow('Invalid customer details response.');
  });
});
