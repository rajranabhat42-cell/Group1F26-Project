/**
 * File Name: useTripScore.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Loads the event analysis for one saved trip and turns it
 * into a score state for the Trip Details screen.
 * User Story: US09 / AB#51
 * Task: AB#53
 *
 * @format
 */

import { useCallback, useEffect, useState } from 'react';

import { onSpeedLimitsSaved } from '../services/SpeedLimitUpdates';
import {
  calculateTripScore,
  type TripEventAnalysis,
  type TripScoreResult,
} from '../services/TripScoreCalculator';

export type TripScoreState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; result: TripScoreResult };

/*
 * Loads the per-category analysis for a trip owned by the signed-in driver.
 * It should reject when the trip cannot be loaded, including when access is
 * denied, and resolve null when the trip has no analysis yet.
 */
export type LoadTripAnalysis = (
  tripId: string,
) => Promise<TripEventAnalysis | null>;

export const TRIP_SCORE_LOAD_ERROR = 'Could not load the trip score.';

const LOADING_STATE: TripScoreState = { status: 'loading' };

interface LoadedScore {
  tripId: string;
  attempt: number;
  state: TripScoreState;
}

export function useTripScore(
  tripId: string,
  loadAnalysis: LoadTripAnalysis,
): { state: TripScoreState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadedScore | null>(null);

  useEffect(() => {
    let isCurrent = true;

    loadAnalysis(tripId).then(
      analysis => {
        if (isCurrent) {
          setLoaded({
            tripId,
            attempt,
            state: { status: 'loaded', result: calculateTripScore(analysis) },
          });
        }
      },
      () => {
        // Keep database details out of the screen.
        if (isCurrent) {
          setLoaded({
            tripId,
            attempt,
            state: { status: 'error', message: TRIP_SCORE_LOAD_ERROR },
          });
        }
      },
    );

    // A late response for an earlier trip or attempt is ignored.
    return () => {
      isCurrent = false;
    };
  }, [tripId, attempt, loadAnalysis]);

  const retry = useCallback(() => {
    setAttempt(current => current + 1);
  }, []);

  // Speed limits are saved after the trip, so reload when they arrive.
  useEffect(
    () =>
      onSpeedLimitsSaved(savedTripId => {
        if (savedTripId === tripId) {
          retry();
        }
      }),
    [tripId, retry],
  );

  // Only show a result that belongs to the trip on screen right now.
  const state =
    loaded !== null && loaded.tripId === tripId && loaded.attempt === attempt
      ? loaded.state
      : LOADING_STATE;

  return { state, retry };
}
