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

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type {
  TripScoreState,
} from '../hooks/useTripScore';

import type {
  CategoryBreakdown,
  TripScoreResult,
} from '../services/TripScoreCalculator';

type TripScoreBreakdownProps = {
  state: TripScoreState;
  onRetry?: () => void;
};

type UnavailableResult = Extract<
  TripScoreResult,
  { status: 'unavailable' }
>;

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  gray: '#667085',
  border: '#E4E7EC',
  background: '#F5F7FA',
  green: '#408565',
  greenLight: '#E9F5EE',
  red: '#B42318',
  warning: '#92651C',
  warningLight: '#FFF4D6',
};

function countLabel(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${
    count === 1 ? singular : plural
  }`;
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

export function getUnavailableMessage(
  result: UnavailableResult,
): string {
  if (result.reason === 'missingAnalysis') {
    return 'No score is available because this trip has not been fully analyzed.';
  }

  if (
    result.categoryStates.speeding ===
    'insufficientData'
  ) {
    return 'No score is available because speed limit data was missing, so speeding could not be checked.';
  }

  return 'No score is available because there was not enough trip data to check every category.';
}

function getScoreColor(
  score: number | null,
): string {
  if (score === null) {
    return COLORS.border;
  }

  if (score >= 80) {
    return COLORS.green;
  }

  if (score >= 60) {
    return COLORS.orange;
  }

  return COLORS.red;
}

function ScoreRing({
  score,
}: {
  score: number | null;
}) {
  const size = 112;
  const radius = 48;
  const segmentCount = 120;

  const normalizedScore =
    score !== null && Number.isFinite(score)
      ? Math.max(0, Math.min(100, score))
      : null;

  const activeSegments =
    normalizedScore !== null
      ? Math.round(
          (normalizedScore / 100) *
            segmentCount,
        )
      : 0;

  const scoreColor =
    getScoreColor(normalizedScore);

  return (
    <View style={styles.ring}>
      {Array.from(
        { length: segmentCount },
        (_, index) => {
          const degrees =
            (index / segmentCount) * 360;

          const radians =
            ((degrees - 90) * Math.PI) / 180;

          const x =
            size / 2 +
            radius * Math.cos(radians);

          const y =
            size / 2 +
            radius * Math.sin(radians);

          return (
            <View
              key={index}
              style={[
                styles.ringSegment,
                {
                  left: x - 2,
                  top: y - 4.5,
                  backgroundColor:
                    index < activeSegments
                      ? scoreColor
                      : COLORS.border,
                  transform: [
                    {
                      rotate: `${degrees}deg`,
                    },
                  ],
                },
              ]}
            />
          );
        },
      )}

      <View style={styles.ringCenter}>
        {normalizedScore !== null ? (
          <Text
            style={styles.score}
            testID="trip-score-value"
            accessibilityLabel={`Trip score ${normalizedScore} out of 100`}
          >
            {`${normalizedScore}`}
          </Text>
        ) : (
          <Text style={styles.score}>
            —
          </Text>
        )}

        <Text style={styles.outOf}>
          / 100
        </Text>
      </View>
    </View>
  );
}

function ScoreHeader({
  score,
  status,
  analyzed = false,
}: {
  score: number | null;
  status: string;
  analyzed?: boolean;
}) {
  return (
    <View style={styles.scoreHeader}>
      <ScoreRing score={score} />

      <View style={styles.scoreInfo}>
        <Text style={styles.sectionTitle}>
          Trip score
        </Text>

        <View
          style={[
            styles.statusBadge,
            analyzed
              ? styles.analyzedBadge
              : styles.pendingBadge,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              analyzed
                ? styles.analyzedText
                : styles.pendingText,
            ]}
          >
            {status}
          </Text>
        </View>

        <Text style={styles.scoreCaption}>
          {analyzed
            ? 'Individual trip score'
            : 'No numerical score available'}
        </Text>
      </View>
    </View>
  );
}

function CategoryRow({
  breakdown,
}: {
  breakdown: CategoryBreakdown;
}) {
  return (
    <View
      style={styles.categoryRow}
      testID={`trip-score-category-${breakdown.category}`}
    >
      <View style={styles.categoryText}>
        <Text style={styles.categoryLabel}>
          {breakdown.label}
        </Text>

        <Text style={styles.categoryDetail}>
          {countLabel(
            breakdown.eventCount,
            'event',
            'events',
          )}
        </Text>

        {breakdown.capReached && (
          <Text style={styles.capText}>
            {`Maximum of ${breakdown.maximumDeduction} points reached`}
          </Text>
        )}
      </View>

      <View style={styles.deductionContainer}>
        <Text
          style={[
            styles.deduction,
            breakdown.deduction > 0 &&
              styles.negativeDeduction,
          ]}
        >
          {breakdown.deduction > 0
            ? `−${breakdown.deduction}`
            : '0'}
        </Text>

        <Text style={styles.deductionDetail}>
          {`${countLabel(
            breakdown.deduction,
            'point',
            'points',
          )} deducted`}
        </Text>
      </View>
    </View>
  );
}

function ScoreContent({
  result,
}: {
  result: TripScoreResult;
}) {
  switch (result.status) {
    case 'scored':
      return (
        <>
          <ScoreHeader
            score={result.totalScore}
            status="Analyzed"
            analyzed
          />

          <View style={styles.totalRow}>
            <Text style={styles.categoryLabel}>
              Starting value
            </Text>

            <Text style={styles.totalValue}>
              {result.startingScore}
            </Text>
          </View>

          {result.categories.map(breakdown => (
            <CategoryRow
              key={breakdown.category}
              breakdown={breakdown}
            />
          ))}

          <View style={styles.finalRow}>
            <Text style={styles.finalLabel}>
              Final trip score
            </Text>

            <Text style={styles.finalValue}>
              {result.totalScore}
            </Text>
          </View>

          <Text
            style={styles.summary}
            testID="trip-score-summary"
          >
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
        <>
          <ScoreHeader
            score={null}
            status="Pending"
          />

          <Text
            style={styles.placeholder}
            testID="trip-score-pending"
          >
            Your score will appear when the trip
            analysis is finished.
          </Text>
        </>
      );

    case 'unavailable':
      return (
        <>
          <ScoreHeader
            score={null}
            status="Insufficient data"
          />

          <Text
            style={styles.placeholder}
            testID="trip-score-unavailable"
          >
            {getUnavailableMessage(result)}
          </Text>
        </>
      );

    case 'failed':
      return (
        <>
          <ScoreHeader
            score={null}
            status="Analysis failed"
          />

          <Text
            style={styles.errorText}
            testID="trip-score-failed"
          >
            The trip analysis did not finish
            correctly, so no score can be shown.
          </Text>
        </>
      );
  }
}

function TripScoreBreakdown({
  state,
  onRetry,
}: TripScoreBreakdownProps) {
  return (
    <View
      style={styles.card}
      testID="trip-score-card"
    >
      {state.status === 'loading' && (
        <>
          <ScoreHeader
            score={null}
            status="Loading"
          />

          <Text
            style={styles.placeholder}
            testID="trip-score-loading"
          >
            Loading trip score...
          </Text>
        </>
      )}

      {state.status === 'error' && (
        <View testID="trip-score-error">
          <ScoreHeader
            score={null}
            status="Unavailable"
          />

          <Text style={styles.errorText}>
            {state.message}
          </Text>

          {onRetry && (
            <Pressable
              style={styles.retryButton}
              onPress={onRetry}
              accessibilityRole="button"
              testID="retry-trip-score"
            >
              <Text style={styles.retryText}>
                Retry
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {state.status === 'loaded' && (
        <ScoreContent result={state.result} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },

  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 16,
  },

  ring: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: COLORS.background,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },

  ringSegment: {
    position: 'absolute',
    width: 4,
    height: 9,
    borderRadius: 2,
  },

  ringCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  score: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.navy,
    textAlign: 'center',
  },

  outOf: {
    fontSize: 12,
    color: COLORS.gray,
    textAlign: 'center',
    marginTop: 2,
  },

  scoreInfo: {
    flex: 1,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 10,
  },

  statusBadge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginBottom: 8,
  },

  analyzedBadge: {
    backgroundColor: COLORS.greenLight,
  },

  pendingBadge: {
    backgroundColor: COLORS.warningLight,
  },

  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  analyzedText: {
    color: COLORS.green,
  },

  pendingText: {
    color: COLORS.warning,
  },

  scoreCaption: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
  },

  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 12,
  },

  categoryText: {
    flex: 1,
  },

  categoryLabel: {
    fontSize: 13,
    color: COLORS.gray,
  },

  categoryDetail: {
    fontSize: 11,
    color: COLORS.gray,
    marginTop: 3,
  },

  capText: {
    fontSize: 11,
    color: COLORS.warning,
    marginTop: 4,
    lineHeight: 16,
  },

  deductionContainer: {
    alignItems: 'flex-end',
  },

  deduction: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
  },

  negativeDeduction: {
    color: COLORS.red,
  },

  deductionDetail: {
    fontSize: 10,
    color: COLORS.gray,
    marginTop: 3,
  },

  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },

  totalValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.navy,
  },

  finalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 8,
    paddingTop: 12,
    paddingBottom: 8,
  },

  finalLabel: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  finalValue: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '800',
  },

  summary: {
    fontSize: 12,
    color: COLORS.gray,
    lineHeight: 18,
    marginTop: 6,
  },

  placeholder: {
    fontSize: 13,
    color: COLORS.gray,
    lineHeight: 20,
  },

  errorText: {
    fontSize: 13,
    color: COLORS.red,
    lineHeight: 20,
    marginVertical: 8,
  },

  retryButton: {
    backgroundColor: COLORS.orange,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginTop: 10,
  },

  retryText: {
    color: COLORS.navy,
    fontWeight: '700',
    fontSize: 14,
  },
});

export default TripScoreBreakdown;