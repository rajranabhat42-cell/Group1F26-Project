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
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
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
  green: '#15803D',
  red: '#B91C1C',
  amber: '#B45309',
};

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

function getScoreColor(score: number): string {
  if (score >= 80) {
    return COLORS.green;
  }

  if (score >= 60) {
    return COLORS.amber;
  }

  return COLORS.red;
}

function formatDate(value: string | null): string {
  if (!value) {
    return 'Not available';
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Not available'
    : date.toLocaleString();
}

function formatDistance(
  value: number | null,
): string {
  if (
    value === null ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return 'Not available';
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
    return 'Not available';
  }

  const totalSeconds = Math.floor(value);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(
    (totalSeconds % 3600) / 60,
  );
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }

  return `${seconds}s`;
}

export default function InsurerCustomerDetailsScreen({
  driverId,
  onBack,
}: Props) {
  const [details, setDetails] =
    useState<InsurerCustomerDetails | null>(null);

  const [loadedDriverId, setLoadedDriverId] =
    useState<string | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const requestId = useRef(0);

  const loadDetails = useCallback(async () => {
    const currentRequest = ++requestId.current;

    setDetails(null);
    setLoadedDriverId(null);
    setError(null);
    setLoading(true);

    try {
      const result =
        await getInsurerCustomerDetails(driverId);

      if (currentRequest === requestId.current) {
        setDetails(result);
        setLoadedDriverId(driverId);
      }
    } catch (err) {
      if (currentRequest === requestId.current) {
        setDetails(null);

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load customer details.',
        );
      }
    } finally {
      if (currentRequest === requestId.current) {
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
    <TouchableOpacity
      onPress={onBack}
      style={styles.backButton}
      accessibilityRole="button"
      testID="insurer-customer-back"
    >
      <Text style={styles.backText}>
        {'← Back to Customers'}
      </Text>
    </TouchableOpacity>
  ) : null;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator
          size="large"
          color={COLORS.orange}
        />

        <Text style={styles.message}>
          Loading customer details...
        </Text>
      </View>
    );
  }

  if (error || !details) {
    return (
      <View style={styles.container}>
        {backButton}

        <Text style={styles.heading}>
          Customer Details
        </Text>

        <Text style={styles.error}>
          {error ||
            'Customer details are unavailable.'}
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={loadDetails}
          accessibilityRole="button"
          testID="retry-customer-details"
        >
          <Text style={styles.buttonText}>
            Retry
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Never display information loaded for another driver.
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

  const scores = details.trips
    .map(trip => trip.driving_score)
    .filter(isValidScore);

  const averageScore =
    scores.length > 0
      ? Math.round(
          scores.reduce(
            (total, score) => total + score,
            0,
          ) / scores.length,
        )
      : null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="insurer-customer-details"
    >
      {backButton}

      <Text style={styles.heading}>
        Customer Driving Information
      </Text>

      <Text style={styles.subtitle}>
        Authorized customer overview
      </Text>

      {/* Customer information */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Customer Information
        </Text>

        <Text style={styles.label}>
          Name
        </Text>

        <Text style={styles.value}>
          {details.customer.full_name ||
            'Not available'}
        </Text>

        <Text style={styles.label}>
          Email
        </Text>

        <Text style={styles.value}>
          {details.customer.email ||
            'Not available'}
        </Text>
      </View>

      {/* Average driving score */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Driving Score
        </Text>

        {averageScore !== null ? (
          <>
            <View style={styles.scoreRow}>
              <Text
                style={[
                  styles.largeScore,
                  {
                    color:
                      getScoreColor(averageScore),
                  },
                ]}
                testID="customer-average-score"
              >
                {averageScore}
              </Text>

              <Text style={styles.scoreMaximum}>
                / 100
              </Text>
            </View>

            <Text style={styles.message}>
              Average across {scores.length} scored{' '}
              {scores.length === 1
                ? 'trip'
                : 'trips'}
              .
            </Text>
          </>
        ) : (
          <Text
            style={styles.message}
            testID="customer-score-unavailable"
          >
            No driving score is currently available.
            Trips require sufficient driving
            measurements and road speed limit data.
          </Text>
        )}

        <View style={styles.statisticsRow}>
          <View style={styles.statistic}>
            <Text style={styles.statisticValue}>
              {details.trips.length}
            </Text>

            <Text style={styles.statisticLabel}>
              Total Trips
            </Text>
          </View>

          <View style={styles.statistic}>
            <Text style={styles.statisticValue}>
              {scores.length}
            </Text>

            <Text style={styles.statisticLabel}>
              Scored Trips
            </Text>
          </View>

          <View style={styles.statistic}>
            <Text style={styles.statisticValue}>
              {details.trips.length -
                scores.length}
            </Text>

            <Text style={styles.statisticLabel}>
              Unscored
            </Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>
          Scores are calculated using the
          project&apos;s score-v1 rules and are
          intended for demonstration purposes.
        </Text>
      </View>

      {/* Trip history */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Trip History
        </Text>

        {details.trips.length === 0 ? (
          <Text style={styles.message}>
            No trips available.
          </Text>
        ) : (
          details.trips.map((trip, index) => (
            <View
              key={`${trip.start_time}-${index}`}
              style={styles.trip}
            >
              <View style={styles.tripHeader}>
                <Text style={styles.tripTitle}>
                  Trip {index + 1}
                </Text>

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
                    testID={`customer-trip-score-${index}`}
                  >
                    Unavailable
                  </Text>
                )}
              </View>

              <Text style={styles.label}>
                Start
              </Text>

              <Text style={styles.value}>
                {formatDate(trip.start_time)}
              </Text>

              <Text style={styles.label}>
                End
              </Text>

              <Text style={styles.value}>
                {formatDate(trip.end_time)}
              </Text>

              <Text style={styles.label}>
                Distance
              </Text>

              <Text style={styles.value}>
                {formatDistance(
                  trip.distance_km,
                )}
              </Text>

              <Text style={styles.label}>
                Duration
              </Text>

              <Text style={styles.value}>
                {formatDuration(
                  trip.duration_seconds,
                )}
              </Text>
            </View>
          ))
        )}
      </View>

      <TouchableOpacity
        style={styles.button}
        onPress={loadDetails}
        accessibilityRole="button"
        testID="refresh-customer-details"
      >
        <Text style={styles.buttonText}>
          Refresh Customer Information
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  content: {
    padding: 20,
    paddingTop: 30,
    paddingBottom: 40,
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },

  heading: {
    fontSize: 25,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 5,
  },

  subtitle: {
    color: COLORS.gray,
    fontSize: 14,
    marginBottom: 22,
  },

  card: {
    backgroundColor: COLORS.white,
    padding: 18,
    borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 14,
  },

  label: {
    fontSize: 13,
    color: COLORS.gray,
    marginTop: 10,
  },

  value: {
    fontSize: 15,
    color: COLORS.navy,
    marginTop: 3,
  },

  message: {
    color: COLORS.gray,
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
  },

  error: {
    color: COLORS.red,
    marginVertical: 16,
  },

  button: {
    backgroundColor: COLORS.navy,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },

  buttonText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },

  backButton: {
    marginBottom: 18,
  },

  backText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '600',
  },

  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },

  largeScore: {
    fontSize: 48,
    fontWeight: '800',
  },

  scoreMaximum: {
    fontSize: 20,
    color: COLORS.gray,
    marginLeft: 6,
  },

  statisticsRow: {
    flexDirection: 'row',
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 18,
  },

  statistic: {
    flex: 1,
    alignItems: 'center',
  },

  statisticValue: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.navy,
  },

  statisticLabel: {
    fontSize: 12,
    color: COLORS.gray,
    marginTop: 4,
    textAlign: 'center',
  },

  disclaimer: {
    marginTop: 18,
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
  },

  trip: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 14,
    marginTop: 10,
    paddingBottom: 10,
  },

  tripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  tripTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.navy,
  },

  tripScore: {
    fontSize: 18,
    fontWeight: '700',
  },

  unavailableScore: {
    fontSize: 13,
    color: COLORS.gray,
    fontWeight: '500',
  },
});