/**
 * File Name: SpeedingEpisodeService.test.ts
 * Project: Mobile Driver Analytics System
 * Description: Tests grouping of consecutive
 * speeding measurements into episodes.
 */

import {
  groupSpeedingEpisodes,
  type SpeedingMeasurement,
} from '../src/services/SpeedingEpisodeService';

function measurement(
  sequenceNo: number,
  timestamp: number,
  measuredValue = 75,
  speedLimitKmh: number | null = 60,
  eventType = 'speeding',
): SpeedingMeasurement {
  return {
    eventType,
    sequenceNo,
    timestamp,
    measuredValue,
    speedLimitKmh,
  };
}

describe('SpeedingEpisodeService', () => {
  it('returns no episodes for empty input', () => {
    expect(groupSpeedingEpisodes([])).toEqual([]);
  });

  it('ignores non-speeding events', () => {
    const events = [
      measurement(0, 1000, 4, null, 'rapid_acceleration'),
      measurement(1, 2000, -4, null, 'harsh_braking'),
    ];

    expect(groupSpeedingEpisodes(events)).toEqual([]);
  });

  it('creates an episode for a single measurement', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000),
    ]);

    expect(episodes).toHaveLength(1);

    expect(episodes[0]).toEqual({
      startSequenceNo: 0,
      endSequenceNo: 0,
      startedAt: 1000,
      endedAt: 1000,
      durationSeconds: 0,
      measurementCount: 1,
      maximumSpeedKmh: 75,
      maximumExcessKmh: 15,
      minimumSpeedLimitKmh: 60,
      maximumSpeedLimitKmh: 60,
    });
  });

  it('groups consecutive speeding measurements', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000, 72),
      measurement(1, 2000, 75),
      measurement(2, 3000, 80),
    ]);

    expect(episodes).toHaveLength(1);
    expect(episodes[0].measurementCount).toBe(3);
    expect(episodes[0].durationSeconds).toBe(2);
    expect(episodes[0].maximumSpeedKmh).toBe(80);
    expect(episodes[0].maximumExcessKmh).toBe(20);
  });

  it('splits episodes when sequence numbers are missing', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000),
      measurement(1, 2000),
      measurement(4, 5000),
      measurement(5, 6000),
    ]);

    expect(episodes).toHaveLength(2);
    expect(episodes[0].measurementCount).toBe(2);
    expect(episodes[1].measurementCount).toBe(2);
  });

  it('splits episodes when the time gap exceeds three seconds', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000),
      measurement(1, 5000),
    ]);

    expect(episodes).toHaveLength(2);
  });

  it('allows a time gap of exactly three seconds', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000),
      measurement(1, 4000),
    ]);

    expect(episodes).toHaveLength(1);
    expect(episodes[0].durationSeconds).toBe(3);
  });

  it('handles changing road speed limits', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000, 75, 60),
      measurement(1, 2000, 65, 50),
      measurement(2, 3000, 85, 70),
    ]);

    expect(episodes).toHaveLength(1);
    expect(episodes[0].minimumSpeedLimitKmh).toBe(50);
    expect(episodes[0].maximumSpeedLimitKmh).toBe(70);
    expect(episodes[0].maximumSpeedKmh).toBe(85);
    expect(episodes[0].maximumExcessKmh).toBe(15);
  });

  it('calculates maximum excess independently of maximum speed', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000, 95, 80),
      measurement(1, 2000, 75, 50),
    ]);

    expect(episodes[0].maximumSpeedKmh).toBe(95);
    expect(episodes[0].maximumExcessKmh).toBe(25);
  });

  it('ignores measurements with unavailable or invalid limits', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000, 75, null),
      measurement(1, 2000, 75, 0),
      measurement(2, 3000, 75, Number.NaN),
    ]);

    expect(episodes).toEqual([]);
  });

  it('sorts measurements without modifying the original array', () => {
    const events = [
      measurement(2, 3000),
      measurement(0, 1000),
      measurement(1, 2000),
    ];

    const episodes = groupSpeedingEpisodes(events);

    expect(episodes).toHaveLength(1);
    expect(episodes[0].startSequenceNo).toBe(0);
    expect(episodes[0].endSequenceNo).toBe(2);

    expect(events.map(event => event.sequenceNo)).toEqual([
      2, 0, 1,
    ]);
  });

  it('splits episodes when timestamps do not increase', () => {
    const episodes = groupSpeedingEpisodes([
      measurement(0, 1000),
      measurement(1, 1000),
    ]);

    expect(episodes).toHaveLength(2);
  });
});