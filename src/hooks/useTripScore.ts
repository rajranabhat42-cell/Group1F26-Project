/**
 * File Name: useTripScore.ts
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Loads trip scores and refreshes them
 * when road speed limits become available.
 * User Story: US09
 */

import { useCallback, useEffect, useState } from 'react';

import {
  calculateTripScore,
  type TripEventAnalysis,
  type TripScoreResult,
} from '../services/TripScoreCalculator';

import {
  onSpeedLimitsSaved,
} from '../services/SpeedLimitUpdates';

export type TripScoreState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; result: TripScoreResult };

export type LoadTripAnalysis = (
  tripId: string,
) => Promise<TripEventAnalysis | null>;

export const TRIP_SCORE_LOAD_ERROR =
  'Could not load the trip score.';

const LOADING_STATE: TripScoreState = {
  status: 'loading',
};

interface LoadedScore {
  tripId: string;
  attempt: number;
  state: TripScoreState;
}

export function useTripScore(
  tripId: string,
  loadAnalysis: LoadTripAnalysis,
): {
  state: TripScoreState;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);

  const [loaded, setLoaded] =
    useState<LoadedScore | null>(null);

  const retry = useCallback(() => {
    setAttempt(current => current + 1);
  }, []);

  // Refresh when road speed limits are saved
  // for the trip currently being displayed.
  useEffect(() => {
    return onSpeedLimitsSaved(updatedTripId => {
      if (updatedTripId === tripId) {
        retry();
      }
    });
  }, [tripId, retry]);

  // Load the trip's driving score.
  useEffect(() => {
    let isCurrent = true;

    loadAnalysis(tripId).then(
      analysis => {
        if (isCurrent) {
          setLoaded({
            tripId,
            attempt,
            state: {
              status: 'loaded',
              result: calculateTripScore(analysis),
            },
          });
        }
      },

      () => {
        if (isCurrent) {
          setLoaded({
            tripId,
            attempt,
            state: {
              status: 'error',
              message: TRIP_SCORE_LOAD_ERROR,
            },
          });
        }
      },
    );

    return () => {
      isCurrent = false;
    };
  }, [tripId, attempt, loadAnalysis]);

  // Prevent displaying an outdated score
  // from another trip or loading attempt.
  const state =
    loaded !== null &&
    loaded.tripId === tripId &&
    loaded.attempt === attempt
      ? loaded.state
      : LOADING_STATE;

  return { state, retry };
}