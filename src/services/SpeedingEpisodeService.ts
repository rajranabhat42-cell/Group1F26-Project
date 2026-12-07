/**
 * File Name: SpeedingEpisodeService.ts
 * Project: Mobile Driver Analytics System
 * Description: Groups consecutive speeding measurements
 * into episodes for display and analysis.
 */

export interface SpeedingMeasurement {
  eventType: string;
  sequenceNo: number;
  timestamp: number;
  measuredValue: number;
  speedLimitKmh: number | null;
}

export interface SpeedingEpisode {
  startSequenceNo: number;
  endSequenceNo: number;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  measurementCount: number;
  maximumSpeedKmh: number;
  maximumExcessKmh: number;
  minimumSpeedLimitKmh: number;
  maximumSpeedLimitKmh: number;
}

const MAX_SAMPLE_GAP_MS = 3000;

export function groupSpeedingEpisodes(
  events: readonly SpeedingMeasurement[],
): SpeedingEpisode[] {
  const speedingEvents = events
    .filter(
      event =>
        event.eventType === 'speeding' &&
        event.speedLimitKmh !== null &&
        Number.isFinite(event.speedLimitKmh) &&
        event.speedLimitKmh > 0 &&
        Number.isFinite(event.measuredValue) &&
        Number.isFinite(event.timestamp),
    )
    .sort(
      (first, second) =>
        first.sequenceNo - second.sequenceNo,
    );

  const episodes: SpeedingEpisode[] = [];

  let currentEpisode: SpeedingEpisode | null = null;

  for (const event of speedingEvents) {
    const speedLimit = event.speedLimitKmh;

    if (speedLimit === null) {
      continue;
    }

    const excessSpeed =
      event.measuredValue - speedLimit;

    const isConsecutive =
      currentEpisode !== null &&
      event.sequenceNo ===
        currentEpisode.endSequenceNo + 1 &&
      event.timestamp > currentEpisode.endedAt &&
      event.timestamp - currentEpisode.endedAt <=
        MAX_SAMPLE_GAP_MS;

    if (currentEpisode !== null && isConsecutive) {
      currentEpisode.endSequenceNo =
        event.sequenceNo;

      currentEpisode.endedAt =
        event.timestamp;

      currentEpisode.durationSeconds =
        (currentEpisode.endedAt -
          currentEpisode.startedAt) /
        1000;

      currentEpisode.measurementCount += 1;

      currentEpisode.maximumSpeedKmh = Math.max(
        currentEpisode.maximumSpeedKmh,
        event.measuredValue,
      );

      currentEpisode.maximumExcessKmh = Math.max(
        currentEpisode.maximumExcessKmh,
        excessSpeed,
      );

      currentEpisode.minimumSpeedLimitKmh =
        Math.min(
          currentEpisode.minimumSpeedLimitKmh,
          speedLimit,
        );

      currentEpisode.maximumSpeedLimitKmh =
        Math.max(
          currentEpisode.maximumSpeedLimitKmh,
          speedLimit,
        );
    } else {
      if (currentEpisode !== null) {
        episodes.push(currentEpisode);
      }

      currentEpisode = {
        startSequenceNo: event.sequenceNo,
        endSequenceNo: event.sequenceNo,
        startedAt: event.timestamp,
        endedAt: event.timestamp,
        durationSeconds: 0,
        measurementCount: 1,
        maximumSpeedKmh: event.measuredValue,
        maximumExcessKmh: excessSpeed,
        minimumSpeedLimitKmh: speedLimit,
        maximumSpeedLimitKmh: speedLimit,
      };
    }
  }

  if (currentEpisode !== null) {
    episodes.push(currentEpisode);
  }

  return episodes;
}