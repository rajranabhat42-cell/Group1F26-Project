/**
 * File Name: TripHistoryService.test.ts
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US07 / AB#46
 */
import { supabase } from '../src/supabase';
import { getTripHistory, getTripSamples, formatTripDuration, formatTripDistance } from '../src/services/TripHistoryService';

jest.mock('../src/supabase', () => ({
  supabase: { auth: { getUser: jest.fn() }, from: jest.fn() },
}));
const auth = supabase.auth.getUser as jest.Mock;
const from = supabase.from as jest.Mock;
const start = '2026-12-03T14:00:00Z';
const end = '2026-12-03T14:25:00Z';
const trip = { id: 'trip-1', start_time: start, end_time: end, distance_km: 12.5, duration_seconds: 1500, recording_status: 'stopped' };
const sample = { recorded_at: start, latitude: 43.45, longitude: -80.49, speed_kmh: 36, acceleration_mps2: 0.5, accuracy_m: 5 };
function history(data: unknown = [trip], error: unknown = null) {
  const q = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), order: jest.fn() };
  q.order.mockReturnValueOnce(q).mockResolvedValueOnce({ data, error });
  from.mockReturnValueOnce(q);
  return q;
}
function ownership(data: unknown = { id: 'trip-1' }, error: unknown = null) {
  const q = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), maybeSingle: jest.fn().mockResolvedValue({ data, error }) };
  from.mockReturnValueOnce(q);
  return q;
}
function page(data: unknown = [sample], error: unknown = null) {
  const q = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), order: jest.fn().mockReturnThis(), range: jest.fn().mockResolvedValue({ data, error }) };
  from.mockReturnValueOnce(q);
  return q;
}
function samples(rows: unknown[] = [sample]) { ownership(); const q = page(rows); page([]); return q; }

beforeEach(() => {
  jest.resetAllMocks();
  auth.mockResolvedValue({ data: { user: { id: 'driver-1' } }, error: null });
});

describe('TripHistoryService formatting', () => {
  test('formats a 25-minute trip', () => expect(formatTripDuration(start, end)).toBe('0h 25m'));
  test('formats a trip longer than one hour', () => expect(formatTripDuration(start, '2026-12-03T15:30:00Z')).toBe('1h 30m'));
  test('handles a zero-duration trip', () => expect(formatTripDuration(start, start)).toBe('0h 0m'));
  test('handles a missing end time', () => expect(formatTripDuration(start, null)).toBe('Incomplete'));
  test('handles invalid dates', () => expect(formatTripDuration('invalid-date', end)).toBe('Unavailable'));
  test('handles an end time before the start time', () => expect(formatTripDuration(end, start)).toBe('Unavailable'));
  test('formats distance using kilometres', () => expect(formatTripDistance(12.5)).toBe('12.50 km'));
  test('rounds distance to two decimal places', () => expect(formatTripDistance(12.567)).toBe('12.57 km'));
  test('handles zero distance', () => expect(formatTripDistance(0)).toBe('0.00 km'));
  test('handles unavailable distance', () => expect(formatTripDistance(null)).toBe('Unavailable'));
});

describe('TripHistoryService retrieval', () => {
  test('maps saved trip fields', async () => {
    history();
    expect(await getTripHistory()).toEqual([{ id: 'trip-1', startedAt: start, endedAt: end, distanceKm: 12.5, durationSeconds: 1500, recordingStatus: 'stopped' }]);
  });
  test('filters history by authenticated driver', async () => {
    const q = history(); await getTripHistory();
    expect(from).toHaveBeenCalledWith('trips'); expect(q.eq).toHaveBeenCalledWith('driver_id', 'driver-1');
  });
  test('requests newest trips first with stable ordering', async () => {
    const q = history(); await getTripHistory();
    expect(q.order).toHaveBeenNthCalledWith(1, 'start_time', { ascending: false });
    expect(q.order).toHaveBeenNthCalledWith(2, 'id', { ascending: false });
  });
  test('returns empty history', async () => { history([]); expect(await getTripHistory()).toEqual([]); });
  test('rejects unauthenticated history requests', async () => {
    auth.mockResolvedValue({ data: { user: null }, error: null });
    await expect(getTripHistory()).rejects.toThrow('You must be signed in'); expect(from).not.toHaveBeenCalled();
  });
  test('rejects unauthenticated GPS requests', async () => {
    auth.mockResolvedValue({ data: { user: null }, error: null });
    await expect(getTripSamples('trip-1')).rejects.toThrow('You must be signed in'); expect(from).not.toHaveBeenCalled();
  });
  test('rejects blank trip IDs', async () => { await expect(getTripSamples('  ')).rejects.toThrow('A valid trip ID is required.'); expect(from).not.toHaveBeenCalled(); });
  test('rejects missing or unauthorized trips before sample query', async () => {
    ownership(null); await expect(getTripSamples('trip-1')).rejects.toThrow('Trip not found or access denied.'); expect(from).toHaveBeenCalledTimes(1);
  });
  test('checks trip ID and driver ID for ownership', async () => {
    const q = ownership(); page([]); await getTripSamples('trip-1');
    expect(q.eq).toHaveBeenCalledWith('id', 'trip-1'); expect(q.eq).toHaveBeenCalledWith('driver_id', 'driver-1');
  });
  test('maps GPS coordinates and timestamp', async () => {
    samples(); expect(await getTripSamples('trip-1')).toEqual([{ timestamp: Date.parse(start), latitude: 43.45, longitude: -80.49, speedMetersPerSecond: 10, accelerationMetersPerSecondSquared: 0.5, accuracyMeters: 5 }]);
  });
  test('filters GPS by selected trip and orders samples', async () => {
    const q = samples(); await getTripSamples('trip-1');
    expect(from).toHaveBeenCalledWith('trip_samples'); expect(q.eq).toHaveBeenCalledWith('trip_id', 'trip-1');
    expect(q.order).toHaveBeenNthCalledWith(1, 'sequence_no', { ascending: true }); expect(q.order).toHaveBeenNthCalledWith(2, 'id', { ascending: true });
  });
  test('converts kilometres per hour to metres per second', async () => {
    samples([{ ...sample, speed_kmh: 72 }]); expect((await getTripSamples('trip-1'))[0].speedMetersPerSecond).toBe(20);
  });
  test('preserves missing speed and acceleration', async () => {
    samples([{ ...sample, speed_kmh: null, acceleration_mps2: null }]);
    expect((await getTripSamples('trip-1'))[0]).toMatchObject({ speedMetersPerSecond: null, accelerationMetersPerSecondSquared: null });
  });
  test('represents missing accuracy as unknown', async () => {
    samples([{ ...sample, accuracy_m: null }]); expect((await getTripSamples('trip-1'))[0].accuracyMeters).toBe(Infinity);
  });
  test('excludes missing coordinates', async () => {
    samples([{ ...sample, latitude: null }, { ...sample, longitude: null }, sample]); expect(await getTripSamples('trip-1')).toHaveLength(1);
  });
  test('excludes out-of-range and nonfinite coordinates', async () => {
    samples([{ ...sample, latitude: 91 }, { ...sample, longitude: -181 }, { ...sample, latitude: NaN }, sample]); expect(await getTripSamples('trip-1')).toHaveLength(1);
  });
  test('excludes invalid timestamps', async () => {
    samples([{ ...sample, recorded_at: 'invalid' }, sample]); expect(await getTripSamples('trip-1')).toHaveLength(1);
  });
  test('treats negative and nonfinite speeds as unavailable', async () => {
    samples([{ ...sample, speed_kmh: -1 }, { ...sample, speed_kmh: Infinity }]); expect((await getTripSamples('trip-1')).map(s => s.speedMetersPerSecond)).toEqual([null, null]);
  });
  test('retrieves multiple pages without truncation', async () => {
    ownership(); const first = page(Array.from({ length: 500 }, () => sample)); const second = page([sample]); const third = page([]);
    expect(await getTripSamples('trip-1')).toHaveLength(501);
    expect(first.range).toHaveBeenCalledWith(0, 499); expect(second.range).toHaveBeenCalledWith(500, 999); expect(third.range).toHaveBeenCalledWith(501, 1000);
  });
  test('stops on empty page and advances by raw rows even if invalid', async () => {
    ownership(); page([{ ...sample, latitude: null }]); const last = page([]);
    expect(await getTripSamples('trip-1')).toEqual([]); expect(last.range).toHaveBeenCalledWith(1, 500); expect(from).toHaveBeenCalledTimes(3);
  });
  test('reports history database errors', async () => {
    history(null, { message: 'offline' }); await expect(getTripHistory()).rejects.toThrow('Unable to retrieve trip history: offline');
  });
  test('reports GPS database errors without returning partial results', async () => {
    ownership(); page([sample]); page(null, { message: 'offline' }); await expect(getTripSamples('trip-1')).rejects.toThrow('Unable to retrieve trip samples: offline');
  });
});
