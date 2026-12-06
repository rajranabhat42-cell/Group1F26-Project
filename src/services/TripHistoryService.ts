/**
 * File Name: TripHistoryService.ts
 * Project: Mobile Driver Analytics System
 * Description: Defines trip history data and formatting.
 * User Story: US07 / AB#44
 */

export interface TripHistoryItem {
  id: string;
  startedAt: string;
  endedAt: string | null;
  distanceKm: number | null;
}

export function formatTripDuration(
  startedAt: string,
  endedAt: string | null,
): string {
  if (!endedAt) {
    return 'Incomplete';
  }

  const duration =
    new Date(endedAt).getTime() -
    new Date(startedAt).getTime();

  if (!Number.isFinite(duration) || duration < 0) {
    return 'Unavailable';
  }

  const minutes = Math.floor(duration / 60000);
  const hours = Math.floor(minutes / 60);

  return `${hours}h ${minutes % 60}m`;
}

export function formatTripDistance(
  distanceKm: number | null,
): string {
  return distanceKm === null
    ? 'Unavailable'
    : `${distanceKm.toFixed(2)} km`;
}