/**
 * File Name: SavedTripDetails.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Loads one saved trip's GPS samples and score for the
 * signed-in driver and shows them on the Trip Details screen.
 * User Story: US09 / AB#51
 * Task: AB#53
 *
 * @format
 */

import React, { useCallback, useEffect, useState } from 'react';

import { useTripScore, type LoadTripAnalysis } from '../hooks/useTripScore';
import {
  loadOwnTripSamples,
  loadTripScoreAnalysis,
} from '../services/TripDataService';
import type { TripHistoryItem } from '../services/TripHistoryService';
import type { LocationSample } from '../services/TripLocationTracker';
import TripDetailsScreen from './TripDetailsScreen';

export const TRIP_SAMPLES_LOAD_ERROR = 'Could not load the GPS route.';

type SavedTripDetailsProps = {
  trip: TripHistoryItem;
  onBack: () => void;
  loadSamples?: (tripId: string) => Promise<LocationSample[]>;
  loadAnalysis?: LoadTripAnalysis;
};

interface LoadedSamples {
  tripId: string;
  attempt: number;
  samples: LocationSample[];
  error: string | null;
}

function SavedTripDetails({
  trip,
  onBack,
  loadSamples = loadOwnTripSamples,
  loadAnalysis = loadTripScoreAnalysis,
}: SavedTripDetailsProps) {
  const { state: scoreState, retry: retryScore } = useTripScore(
    trip.id,
    loadAnalysis,
  );

  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadedSamples | null>(null);

  useEffect(() => {
    let isCurrent = true;

    loadSamples(trip.id).then(
      samples => {
        if (isCurrent) {
          setLoaded({ tripId: trip.id, attempt, samples, error: null });
        }
      },
      () => {
        if (isCurrent) {
          setLoaded({
            tripId: trip.id,
            attempt,
            samples: [],
            error: TRIP_SAMPLES_LOAD_ERROR,
          });
        }
      },
    );

    return () => {
      isCurrent = false;
    };
  }, [trip.id, attempt, loadSamples]);

  const retrySamples = useCallback(() => {
    setAttempt(current => current + 1);
  }, []);

  // Never show samples that belong to a different trip.
  const current =
    loaded !== null && loaded.tripId === trip.id && loaded.attempt === attempt
      ? loaded
      : null;

  return (
    <TripDetailsScreen
      trip={trip}
      samples={current?.samples ?? []}
      isLoadingSamples={current === null}
      samplesError={current?.error ?? null}
      onRetrySamples={retrySamples}
      scoreState={scoreState}
      onRetryScore={retryScore}
      onBack={onBack}
    />
  );
}

export default SavedTripDetails;
