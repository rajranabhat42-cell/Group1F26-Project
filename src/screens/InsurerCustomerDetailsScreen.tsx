/**
 * File Name: InsurerCustomerDetailsScreen.tsx
 * Project: Mobile Driver Analytics System
 * Description: Displays authorized customer information,
 * driving scores, and saved trip summaries.
 * User Story: US13
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  getInsurerCustomerDetails,
  type InsurerCustomerDetails,
} from '../services/InsurerCustomerService';

type Props = {
  driverId: string;
  onBack?: () => void;
};

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  background: '#F5F7FA',
  gray: '#667085',
  border: '#E4E7EC',
  green: '#408565',
  red: '#B42318',
  amber: '#D97706',
  lightGreen: '#77D4A5',
  lightOrange: '#FFB36B',
  lightRed: '#FCA5A5',
  lightText: '#D0D5DD',
  darkBorder: '#45536A',
};

const RING_SIZE = 112;
const RING_RADIUS = 48;
const RING_SEGMENTS = 120;

function isValidScore(
  value: unknown,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

function getScoreColor(
  score: number,
): string {
  if (score >= 80) {
    return COLORS.green;
  }

  if (score >= 60) {
    return COLORS.amber;
  }

  return COLORS.red;
}

function getRingColor(
  score: number,
): string {
  if (score >= 80) {
    return COLORS.lightGreen;
  }

  if (score >= 60) {
    return COLORS.lightOrange;
  }

  return COLORS.lightRed;
}

function formatDate(
  value: string | null,
): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    },
  );
}

function formatTime(
  value: string | null,
): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleTimeString(
    'en-GB',
    {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    },
  );
}

function formatTripHeading(
  value: string | null,
): string {
  if (!value) {
    return 'Date unavailable';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  const day = date.toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
    },
  );

  const time = date.toLocaleTimeString(
    'en-GB',
    {
      hour: '2-digit',
      minute: '2-digit',
    },
  );

  return `${day} · ${time}`;
}

function formatTripTimeRange(
  start: string | null,
  end: string | null,
): string {
  const startDate = formatDate(start);
  const endDate = formatDate(end);

  if (startDate === endDate) {
    return `${formatTime(start)} – ${formatTime(end)}`;
  }

  return (
    `${startDate}, ${formatTime(start)}` +
    ` – ${endDate}, ${formatTime(end)}`
  );
}

function formatDistance(
  value: number | null,
): string {
  if (
    value === null ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return '—';
  }

  return `${value.toFixed(2)} km`;
}

function formatDuration(
  value: number | null,
): string {
  if (
    value === null ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return '—';
  }

  const totalSeconds = Math.floor(value);

  const hours = Math.floor(
    totalSeconds / 3600,
  );

  const minutes = Math.floor(
    (totalSeconds % 3600) / 60,
  );

  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m${
      seconds > 0
        ? ` ${seconds}s`
        : ''
    }`;
  }

  if (minutes > 0) {
    return `${minutes}m${
      seconds > 0
        ? ` ${seconds}s`
        : ''
    }`;
  }

  return `${seconds}s`;
}

/**
 * Circular score indicator using native views.
 * No external chart or SVG dependency is required.
 */
function ScoreRing({
  score,
}: {
  score: number | null;
}) {
  const activeSegments =
    score === null
      ? 0
      : Math.round(
          (score / 100) *
            RING_SEGMENTS,
        );

  const activeColor =
    score === null
      ? COLORS.darkBorder
      : getRingColor(score);

  return (
    <View
      style={styles.ringContainer}
      accessible
      accessibilityLabel={
        score === null
          ? 'Average driving score unavailable'
          : `Average driving score ${score} out of 100`
      }
    >
      {Array.from(
        { length: RING_SEGMENTS },
        (_, index) => {
          const angle =
            (index / RING_SEGMENTS) *
              Math.PI *
              2 -
            Math.PI / 2;

          const x =
            RING_SIZE / 2 +
            RING_RADIUS *
              Math.cos(angle);

          const y =
            RING_SIZE / 2 +
            RING_RADIUS *
              Math.sin(angle);

          return (
            <View
              key={index}
              style={[
                styles.ringSegment,
                {
                  left: x - 4,
                  top: y - 4,
                  backgroundColor:
                    index < activeSegments
                      ? activeColor
                      : COLORS.darkBorder,
                },
              ]}
            />
          );
        },
      )}

      <View style={styles.ringCenter}>
        {score === null ? (
          <Text
            style={styles.ringUnavailable}
          >
            —
          </Text>
        ) : (
          <Text
            style={styles.ringScore}
            testID="customer-average-score"
          >
            {score}
          </Text>
        )}

        <Text style={styles.ringMaximum}>
          / 100
        </Text>
      </View>
    </View>
  );
}

function ScoreStatistic({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  return (
    <View style={styles.statistic}>
      <Text style={styles.statisticValue}>
        {value}
      </Text>

      <Text style={styles.statisticLabel}>
        {label}
      </Text>
    </View>
  );
}

export default function InsurerCustomerDetailsScreen({
  driverId,
  onBack,
}: Props) {
  const [details, setDetails] =
    useState<InsurerCustomerDetails | null>(
      null,
    );

  const [loadedDriverId, setLoadedDriverId] =
    useState<string | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const requestId = useRef(0);

  // Preserve the existing authenticated
  // customer information retrieval.
  const loadDetails = useCallback(async () => {
    const currentRequest =
      ++requestId.current;

    // Clear previously loaded information.
    // Access may have been revoked.
    setDetails(null);
    setLoadedDriverId(null);
    setError(null);
    setLoading(true);

    try {
      const result =
        await getInsurerCustomerDetails(
          driverId,
        );

      if (
        currentRequest ===
        requestId.current
      ) {
        setDetails(result);
        setLoadedDriverId(driverId);
      }
    } catch (err) {
      if (
        currentRequest ===
        requestId.current
      ) {
        setDetails(null);

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load customer details.',
        );
      }
    } finally {
      if (
        currentRequest ===
        requestId.current
      ) {
        setLoading(false);
      }
    }
  }, [driverId]);

  useEffect(() => {
    loadDetails();

    return () => {
      requestId.current += 1;
    };
  }, [loadDetails]);

  const backButton = onBack ? (
    <Pressable
      onPress={onBack}
      style={styles.backButton}
      accessibilityRole="button"
      testID="insurer-customer-back"
    >
      <View style={styles.backChevron} />

      <Text style={styles.backText}>
        Back to Customers
      </Text>
    </Pressable>
  ) : null;

  // Loading state.
  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.stateHeader}>
          {backButton}

          <Text style={styles.eyebrow}>
            CUSTOMER OVERVIEW
          </Text>

          <Text style={styles.heading}>
            Customer Details
          </Text>
        </View>

        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={COLORS.orange}
          />

          <Text style={styles.message}>
            Loading customer details...
          </Text>
        </View>
      </View>
    );
  }

  // Error or access-denied state.
  if (error || !details) {
    return (
      <View style={styles.container}>
        <View style={styles.stateHeader}>
          {backButton}

          <Text style={styles.eyebrow}>
            CUSTOMER OVERVIEW
          </Text>

          <Text style={styles.heading}>
            Customer Details
          </Text>
        </View>

        <View style={styles.content}>
          <View style={styles.errorCard}>
            <View style={styles.errorIcon}>
              <Text style={styles.errorIconText}>
                !
              </Text>
            </View>

            <Text style={styles.errorTitle}>
              Unable to load information
            </Text>

            <Text style={styles.error}>
              {error ||
                'Customer details are unavailable.'}
            </Text>

            <Pressable
              style={styles.button}
              onPress={loadDetails}
              accessibilityRole="button"
              testID="retry-customer-details"
            >
              <Text style={styles.buttonText}>
                Retry
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  // Never display information loaded for
  // a different driver.
  if (loadedDriverId !== driverId) {
    return (
      <View style={styles.center}>
        <ActivityIndicator
          size="large"
          color={COLORS.orange}
        />
      </View>
    );
  }

  // Existing average-score calculation.
  // Unscored trips are excluded.
  const scores = details.trips
    .map(trip => trip.driving_score)
    .filter(isValidScore);

  const averageScore =
    scores.length > 0
      ? Math.round(
          scores.reduce(
            (total, score) =>
              total + score,
            0,
          ) / scores.length,
        )
      : null;

  const totalTrips =
    details.trips.length;

  const scoredTrips =
    scores.length;

  const unscoredTrips =
    totalTrips - scoredTrips;

  return (
    <View
      style={styles.container}
      testID="insurer-customer-details"
    >
      {/* Customer header */}

      <View style={styles.header}>
        <View style={styles.headerTop}>
          {backButton}

          <Pressable
            onPress={loadDetails}
            accessibilityRole="button"
            accessibilityLabel="Refresh customer information"
            testID="refresh-customer-details"
            style={({ pressed }) => [
              styles.refreshButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.refreshSymbol}>
              ⟳
            </Text>
          </Pressable>
        </View>

        <Text style={styles.eyebrow}>
          CUSTOMER OVERVIEW
        </Text>

        <Text style={styles.heading}>
          {details.customer.full_name ||
            'Name unavailable'}
        </Text>

        <Text style={styles.email}>
          {details.customer.email ||
            'Email unavailable'}
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={
          styles.content
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Average driving score */}

        <View style={styles.scoreCard}>
          <Text style={styles.scoreCardTitle}>
            Average driving score
          </Text>

          <View style={styles.scoreOverview}>
            <ScoreRing score={averageScore} />

            <View style={styles.scoreDescription}>
              {averageScore === null ? (
                <>
                  <Text
                    style={styles.scoreStatus}
                    testID="customer-score-unavailable"
                  >
                    Insufficient data
                  </Text>

                  <Text style={styles.scoreMessage}>
                    No scored trips available.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.scoreStatus}>
                    Average trip score
                  </Text>

                  <Text style={styles.scoreMessage}>
                    Based on {scoredTrips}{' '}
                    {scoredTrips === 1
                      ? 'scored trip'
                      : 'scored trips'}
                    .
                  </Text>
                </>
              )}
            </View>
          </View>

          <View style={styles.darkDivider} />

          <View style={styles.statisticsRow}>
            <ScoreStatistic
              value={totalTrips}
              label="Total trips"
            />

            <View style={styles.verticalDivider} />

            <ScoreStatistic
              value={scoredTrips}
              label="Scored"
            />

            <View style={styles.verticalDivider} />

            <ScoreStatistic
              value={unscoredTrips}
              label="Unscored"
            />
          </View>

          <Text style={styles.scoreDisclaimer}>
            Demonstration scores · score-v1
          </Text>
        </View>

        {/* Trip history heading */}

        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>
            Trip History
          </Text>

          <Text style={styles.historyCount}>
            {totalTrips}{' '}
            {totalTrips === 1
              ? 'trip'
              : 'trips'}
          </Text>
        </View>

        {/* Trip history */}

        {totalTrips === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              No trips available.
            </Text>

            <Text style={styles.emptyMessage}>
              Shared trips will appear here
              when available.
            </Text>
          </View>
        ) : (
          details.trips.map(
            (trip, index) => (
              <View
                key={`${trip.start_time}-${index}`}
                style={styles.tripCard}
              >
                <View style={styles.tripHeader}>
                  <View style={styles.tripIdentity}>
                    <Text style={styles.tripTitle}>
                      {formatTripHeading(
                        trip.start_time,
                      )}
                    </Text>

                    <Text style={styles.tripTime}>
                      {formatTripTimeRange(
                        trip.start_time,
                        trip.end_time,
                      )}
                    </Text>
                  </View>

                  <View style={styles.tripScoreBadge}>
                    {isValidScore(
                      trip.driving_score,
                    ) ? (
                      <Text
                        style={[
                          styles.tripScore,
                          {
                            color: getScoreColor(
                              trip.driving_score,
                            ),
                          },
                        ]}
                        testID={`customer-trip-score-${index}`}
                      >
                        {trip.driving_score}/100
                      </Text>
                    ) : (
                      <Text
                        style={styles.unavailableScore}
                        accessibilityLabel="Unavailable"
                        testID={`customer-trip-score-${index}`}
                      >
                        —
                      </Text>
                    )}

                    <Text style={styles.tripScoreLabel}>
                      Score
                    </Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.tripMetrics}>
                  <View style={styles.metricColumn}>
                    <Text style={styles.metricLabel}>
                      Distance
                    </Text>

                    <Text style={styles.metricValue}>
                      {formatDistance(
                        trip.distance_km,
                      )}
                    </Text>
                  </View>

                  <View style={styles.metricColumn}>
                    <Text style={styles.metricLabel}>
                      Duration
                    </Text>

                    <Text style={styles.metricValue}>
                      {formatDuration(
                        trip.duration_seconds,
                      )}
                    </Text>
                  </View>
                </View>
              </View>
            ),
          )
        )}

        {/* Missing-data legend */}

        {details.trips.some(
          trip =>
            !isValidScore(
              trip.driving_score,
            ) ||
            formatDistance(
              trip.distance_km,
            ) === '—' ||
            formatDuration(
              trip.duration_seconds,
            ) === '—' ||
            !trip.start_time ||
            !trip.end_time,
        ) && (
          <Text style={styles.legend}>
            — Insufficient or unavailable data
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
  },

  header: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
  },

  stateHeader: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingVertical: 20,
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },

  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingRight: 12,
    gap: 8,
  },

  backChevron: {
    width: 8,
    height: 8,
    borderLeftWidth: 1.8,
    borderBottomWidth: 1.8,
    borderColor: COLORS.navy,
    transform: [
      { rotate: '45deg' },
    ],
    marginLeft: 2,
  },

  backText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
  },

  refreshButton: {
    width: 40,
    height: 40,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  refreshSymbol: {
    color: COLORS.navy,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '500',
    textAlign: 'center',
  },

  pressed: {
    opacity: 0.7,
  },

  eyebrow: {
    color: COLORS.gray,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    marginBottom: 8,
  },

  heading: {
    color: COLORS.navy,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.6,
  },

  email: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 7,
  },

  scoreCard: {
    backgroundColor: COLORS.navy,
    borderRadius: 18,
    padding: 18,
    marginBottom: 22,
  },

  scoreCardTitle: {
    color: COLORS.lightText,
    fontSize: 15,
    fontWeight: '600',
  },

  scoreOverview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginTop: 16,
    marginBottom: 16,
  },

  ringContainer: {
    width: RING_SIZE,
    height: RING_SIZE,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },

  ringSegment: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  ringCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  ringScore: {
    color: COLORS.white,
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 39,
  },

  ringUnavailable: {
    color: COLORS.white,
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 39,
  },

  ringMaximum: {
    color: COLORS.lightText,
    fontSize: 13,
    marginTop: 2,
  },

  scoreDescription: {
    flex: 1,
  },

  scoreStatus: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 23,
  },

  scoreMessage: {
    color: COLORS.lightText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },

  darkDivider: {
    height: 1,
    backgroundColor: COLORS.darkBorder,
    marginBottom: 16,
  },

  statisticsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  statistic: {
    flex: 1,
    alignItems: 'center',
  },

  statisticValue: {
    color: COLORS.white,
    fontSize: 25,
    fontWeight: '700',
  },

  statisticLabel: {
    color: COLORS.lightText,
    fontSize: 12,
    marginTop: 5,
    textAlign: 'center',
  },

  verticalDivider: {
    width: 1,
    height: 34,
    backgroundColor: COLORS.darkBorder,
  },

  scoreDisclaimer: {
    color: COLORS.lightText,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 16,
  },

  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 2,
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 21,
    fontWeight: '700',
  },

  historyCount: {
    color: COLORS.gray,
    fontSize: 14,
    fontWeight: '500',
  },

  tripCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
  },

  tripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  tripIdentity: {
    flex: 1,
  },

  tripTitle: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 5,
  },

  tripTime: {
    color: COLORS.gray,
    fontSize: 13,
    lineHeight: 19,
  },

  tripScoreBadge: {
    backgroundColor: COLORS.background,
    borderRadius: 11,
    minWidth: 64,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tripScore: {
    fontSize: 17,
    fontWeight: '800',
  },

  unavailableScore: {
    color: COLORS.gray,
    fontSize: 21,
    fontWeight: '600',
    lineHeight: 25,
  },

  tripScoreLabel: {
    color: COLORS.gray,
    fontSize: 10,
    fontWeight: '500',
    marginTop: 3,
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },

  tripMetrics: {
    flexDirection: 'row',
    gap: 12,
  },

  metricColumn: {
    flex: 1,
  },

  metricLabel: {
    color: COLORS.gray,
    fontSize: 12,
    marginBottom: 5,
  },

  metricValue: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '600',
  },

  legend: {
    color: COLORS.gray,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 6,
  },

  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },

  emptyTitle: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },

  emptyMessage: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },

  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },

  message: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
  },

  errorCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
  },

  errorIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEECEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },

  errorIconText: {
    color: COLORS.red,
    fontSize: 25,
    fontWeight: '700',
  },

  errorTitle: {
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },

  error: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 10,
  },

  button: {
    backgroundColor: COLORS.orange,
    paddingHorizontal: 32,
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
    marginTop: 20,
  },

  buttonText: {
    color: COLORS.navy,
    fontWeight: '700',
    fontSize: 15,
  },
});