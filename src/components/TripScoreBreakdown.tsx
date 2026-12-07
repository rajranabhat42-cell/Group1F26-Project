/**
 * File Name: TripScoreBreakdown.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Shows the score and deductions for a saved trip.
 * User Story: US09 / AB#51
 * Task: AB#53
 *
 * @format
 */

import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import type { TripScoreState } from '../hooks/useTripScore';
import type {
  CategoryBreakdown,
  TripScoreResult,
} from '../services/TripScoreCalculator';

type TripScoreBreakdownProps = {
  state: TripScoreState;
  onRetry?: () => void;
};

type UnavailableResult = Extract<TripScoreResult, { status: 'unavailable' }>;

const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
const OSM_FIX_MAP_URL = 'https://www.openstreetmap.org/fixthemap';

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatScoreSummary(
  startingScore: number,
  totalDeduction: number,
  totalScore: number,
): string {
  return `${startingScore} starting points, ${countLabel(
    totalDeduction,
    'point',
    'points',
  )} deducted, ${totalScore} out of 100.`;
}

export function getUnavailableMessage(result: UnavailableResult): string {
  if (result.reason === 'missingAnalysis') {
    return 'No score is available because this trip has not been fully analyzed.';
  }

  // The rules treat an unknown speed limit as insufficient speeding data.
  if (result.categoryStates.speeding === 'insufficientData') {
    return 'No score is available because speed limit data was missing, so speeding could not be checked.';
  }

  return 'No score is available because there was not enough trip data to check every category.';
}

function CategoryRow({ breakdown }: { breakdown: CategoryBreakdown }) {
  return (
    <View
      style={styles.categoryRow}
      testID={`trip-score-category-${breakdown.category}`}
    >
      <View style={styles.categoryText}>
        <Text style={styles.categoryLabel}>{breakdown.label}</Text>
        <Text style={styles.categoryDetail}>
          {countLabel(breakdown.eventCount, 'event', 'events')}
        </Text>
        {breakdown.capReached && (
          <Text style={styles.categoryDetail}>
            {`Maximum of ${breakdown.maximumDeduction} points reached`}
          </Text>
        )}
      </View>
      <Text style={styles.deduction}>
        {`${countLabel(breakdown.deduction, 'point', 'points')} deducted`}
      </Text>
    </View>
  );
}

function ScoreContent({ result }: { result: TripScoreResult }) {
  switch (result.status) {
    case 'scored':
      return (
        <>
          <Text
            style={styles.score}
            testID="trip-score-value"
            accessibilityLabel={`Trip score ${result.totalScore} out of 100`}
          >
            {`${result.totalScore}`}
          </Text>
          <Text style={styles.outOf}>out of 100</Text>

          {result.categories.map(breakdown => (
            <CategoryRow key={breakdown.category} breakdown={breakdown} />
          ))}

          <Text style={styles.summary} testID="trip-score-summary">
            {formatScoreSummary(
              result.startingScore,
              result.totalDeduction,
              result.totalScore,
            )}
          </Text>
        </>
      );
    case 'pending':
      return (
        <Text style={styles.placeholder} testID="trip-score-pending">
          Your score will appear when the trip analysis is finished.
        </Text>
      );
    case 'unavailable':
      return (
        <Text style={styles.placeholder} testID="trip-score-unavailable">
          {getUnavailableMessage(result)}
        </Text>
      );
    case 'failed':
      return (
        <Text style={styles.errorText} testID="trip-score-failed">
          The trip analysis did not finish correctly, so no score can be
          shown.
        </Text>
      );
  }
}

function TripScoreBreakdown({ state, onRetry }: TripScoreBreakdownProps) {
  return (
    <View style={styles.card} testID="trip-score-card">
      <Text style={styles.sectionTitle}>Trip Score</Text>

      {state.status === 'loading' && (
        <Text style={styles.placeholder} testID="trip-score-loading">
          Loading trip score...
        </Text>
      )}

      {state.status === 'error' && (
        <View testID="trip-score-error">
          <Text style={styles.errorText}>{state.message}</Text>

          {onRetry && (
            <Pressable
              style={styles.retryButton}
              onPress={onRetry}
              accessibilityRole="button"
              testID="retry-trip-score"
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          )}
        </View>
      )}

      {state.status === 'loaded' && <ScoreContent result={state.result} />}

      {/* Speed limits come from OpenStreetMap, which requires this credit. */}
      {state.status === 'loaded' && (
        <Text style={styles.attribution} testID="osm-attribution">
          Speed limits: ©{' '}
          <Text
            style={styles.link}
            accessibilityRole="link"
            onPress={() => Linking.openURL(OSM_COPYRIGHT_URL)}
          >
            OpenStreetMap
          </Text>{' '}
          contributors (ODbL).{' '}
          <Text
            style={styles.link}
            accessibilityRole="link"
            onPress={() => Linking.openURL(OSM_FIX_MAP_URL)}
          >
            Report a map error
          </Text>
        </Text>
      )}
    </View>
  );
}

// Matches the card styles on the Trip Details screen.
const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E3D9CC',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#3E2C23',
    marginBottom: 12,
  },
  score: {
    fontSize: 44,
    fontWeight: '700',
    color: '#3E2C23',
    textAlign: 'center',
  },
  outOf: {
    fontSize: 15,
    color: '#7A6555',
    textAlign: 'center',
    marginBottom: 12,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E3D9CC',
  },
  categoryText: {
    flex: 1,
    paddingRight: 12,
  },
  categoryLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3E2C23',
  },
  categoryDetail: {
    fontSize: 14,
    color: '#7A6555',
    marginTop: 2,
  },
  deduction: {
    fontSize: 15,
    fontWeight: '600',
    color: '#B91C1C',
  },
  summary: {
    fontSize: 14,
    color: '#3E2C23',
    marginTop: 12,
  },
  placeholder: {
    fontSize: 14,
    color: '#7A6555',
    paddingVertical: 16,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#B91C1C',
    marginVertical: 8,
  },
  retryButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  retryText: {
    color: '#14233D',
    fontWeight: '700',
    fontSize: 15,
  },
  attribution: {
    fontSize: 12,
    color: '#7A6555',
    marginTop: 12,
  },
  link: {
    color: '#3E2C23',
    textDecorationLine: 'underline',
  },
});

export default TripScoreBreakdown;
