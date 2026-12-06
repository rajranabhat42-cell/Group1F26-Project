/**
 * File Name: TripHistoryService.test.ts
 * Project: Mobile Driver Analytics System
 * User Story: US07 / AB#46
 * Description: Tests trip history formatting.
 */

 jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn(),
  },
}));

import {
  formatTripDuration,
  formatTripDistance,
} from '../src/services/TripHistoryService';

describe('TripHistoryService', () => {
  test('formats a 25-minute trip', () => {
    expect(
      formatTripDuration(
        '2026-12-03T14:00:00Z',
        '2026-12-03T14:25:00Z',
      ),
    ).toBe('0h 25m');
  });

  test('formats a trip longer than one hour', () => {
    expect(
      formatTripDuration(
        '2026-12-03T14:00:00Z',
        '2026-12-03T15:30:00Z',
      ),
    ).toBe('1h 30m');
  });

  test('handles a zero-duration trip', () => {
    expect(
      formatTripDuration(
        '2026-12-03T14:00:00Z',
        '2026-12-03T14:00:00Z',
      ),
    ).toBe('0h 0m');
  });

  test('handles a missing end time', () => {
    expect(
      formatTripDuration(
        '2026-12-03T14:00:00Z',
        null,
      ),
    ).toBe('Incomplete');
  });

  test('handles invalid dates', () => {
    expect(
      formatTripDuration(
        'invalid-date',
        '2026-12-03T14:00:00Z',
      ),
    ).toBe('Unavailable');
  });

  test('handles an end time before the start time', () => {
    expect(
      formatTripDuration(
        '2026-12-03T15:00:00Z',
        '2026-12-03T14:00:00Z',
      ),
    ).toBe('Unavailable');
  });

  test('formats distance using kilometres', () => {
    expect(formatTripDistance(12.5))
      .toBe('12.50 km');
  });

  test('rounds distance to two decimal places', () => {
    expect(formatTripDistance(12.567))
      .toBe('12.57 km');
  });

  test('handles zero distance', () => {
    expect(formatTripDistance(0))
      .toBe('0.00 km');
  });

  test('handles unavailable distance', () => {
    expect(formatTripDistance(null))
      .toBe('Unavailable');
  });
});