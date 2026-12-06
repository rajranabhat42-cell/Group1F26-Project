/**
 * File Name: TripDetailsScreen.tsx
 * Project: Mobile Driver Analytics System
 * Description: Displays trip details, route and statistics.
 * User Story: US07 / AB#45
 */

import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import TripRoute from '../components/TripRoute';
import TripScoreBreakdown from '../components/TripScoreBreakdown';
import type { TripScoreState } from '../hooks/useTripScore';

import {
  formatTripDistance,
  formatTripDuration,
  type TripHistoryItem,
} from '../services/TripHistoryService';

import {
  calculateTripStatistics,
} from '../services/TripStatisticsService';

import type {
  LocationSample,
} from '../services/TripLocationTracker';

type TripDetailsScreenProps = {
  trip: TripHistoryItem;
  samples?: LocationSample[];
  isLoadingSamples?: boolean;
  samplesError?: string | null;
  onRetrySamples?: () => void;
  scoreState?: TripScoreState;
  onRetryScore?: () => void;
  onBack: () => void;
};

function TripDetailsScreen({
  trip,
  samples = [],
  isLoadingSamples = false,
  samplesError = null,
  onRetrySamples,
  scoreState,
  onRetryScore,
  onBack,
}: TripDetailsScreenProps) {
  const statistics = calculateTripStatistics(samples);

  const distance =
    trip.distanceKm ??
    (statistics.totalSamples >= 2
      ? statistics.distanceKm
      : null);

  const formatSpeed = (speed: number | null) =>
    speed === null
      ? 'Unavailable'
      : `${speed.toFixed(1)} km/h`;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="trip-details-screen"
    >
      <Pressable
        style={styles.backButton}
        onPress={onBack}
        accessibilityRole="button"
        testID="back-to-history"
      >
        <Text style={styles.backText}>
          Back to Dashboard
        </Text>
      </Pressable>

      <Text style={styles.title}>Trip Details</Text>

      <Text style={styles.subtitle}>
        Review your recorded journey
      </Text>

      {/* Trip Summary */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Trip Summary
        </Text>

        <Text style={styles.label}>Start Time</Text>
        <Text style={styles.value}>
          {new Date(trip.startedAt).toLocaleString()}
        </Text>

        <Text style={styles.label}>End Time</Text>
        <Text style={styles.value}>
          {trip.endedAt
            ? new Date(trip.endedAt).toLocaleString()
            : 'Unavailable'}
        </Text>

        <Text style={styles.label}>Distance</Text>
        <Text style={styles.value}>
          {formatTripDistance(distance)}
        </Text>

        <Text style={styles.label}>Duration</Text>
        <Text style={styles.value}>
          {formatTripDuration(
            trip.startedAt,
            trip.endedAt,
          )}
        </Text>

        <Text style={styles.label}>Save Status</Text>
        <Text style={styles.savedText}>Saved</Text>
      </View>

      {/* Trip Score (US09) */}
      {scoreState && (
        <TripScoreBreakdown state={scoreState} onRetry={onRetryScore} />
      )}

      {/* Trip Route */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Trip Route
        </Text>

        {isLoadingSamples ? (
          <Text style={styles.placeholder}>
            Loading GPS route...
          </Text>
        ) : samplesError ? (
          <View>
            <Text style={styles.errorText}>
              {samplesError}
            </Text>

            {onRetrySamples && (
              <Pressable
                style={styles.retryButton}
                onPress={onRetrySamples}
                accessibilityRole="button"
                testID="retry-trip-samples"
              >
                <Text style={styles.backText}>
                  Retry
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <TripRoute samples={samples} />
        )}
      </View>

      {/* Driving Statistics */}
      <View
        style={styles.card}
        testID="driving-statistics"
      >
        <Text style={styles.sectionTitle}>
          Driving Statistics
        </Text>

        {isLoadingSamples ? (
          <Text style={styles.placeholder}>
            Loading driving statistics...
          </Text>
        ) : samplesError ? (
          <Text style={styles.errorText}>
            Unable to load driving statistics.
          </Text>
        ) : (
          <>
            <Text style={styles.label}>
              Average Recorded Speed
            </Text>
            <Text style={styles.value}>
              {formatSpeed(statistics.averageSpeedKmh)}
            </Text>

            <Text style={styles.label}>
              Maximum Speed
            </Text>
            <Text style={styles.value}>
              {formatSpeed(statistics.maximumSpeedKmh)}
            </Text>

            <Text style={styles.label}>
              GPS Samples Recorded
            </Text>
            <Text style={styles.value}>
              {statistics.totalSamples}
            </Text>

            {statistics.totalSamples === 0 && (
              <Text style={styles.placeholder}>
                No GPS measurements available.
              </Text>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F5F0E8',
  },
  content: {
    padding: 20,
    paddingTop: 48,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#3E2C23',
  },
  subtitle: {
    fontSize: 15,
    color: '#7A6555',
    marginTop: 4,
    marginBottom: 24,
  },
  backButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 10,
    padding: 14,
    marginBottom: 24,
    alignItems: 'center',
  },
  backText: {
    color: '#14233D',
    fontWeight: '700',
    fontSize: 15,
  },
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
  label: {
    fontSize: 14,
    color: '#7A6555',
    marginTop: 10,
  },
  value: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3E2C23',
    marginTop: 4,
  },
  savedText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#16A34A',
    marginTop: 4,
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
});

export default TripDetailsScreen;