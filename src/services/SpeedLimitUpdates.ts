/**
 * File Name: SpeedLimitUpdates.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Tells open screens when speed limits have been saved for a
 * trip, so its score can be loaded again.
 * User Story: US09 / AB#51
 * Task: AB#52
 *
 * @format
 */

export type SpeedLimitsSavedListener = (tripId: string) => void;

const listeners = new Set<SpeedLimitsSavedListener>();

// Returns a function that stops listening.
export function onSpeedLimitsSaved(
  listener: SpeedLimitsSavedListener,
): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function notifySpeedLimitsSaved(tripId: string): void {
  listeners.forEach(listener => {
    try {
      listener(tripId);
    } catch (error) {
      // One screen's problem must not stop the others from refreshing.
      console.warn('[US09] Speed limit listener failed:', error);
    }
  });
}
