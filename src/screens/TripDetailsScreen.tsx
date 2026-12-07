
/**
 * File Name: TripDetailsScreen.tsx
 * Project: Mobile Driver Analytics System
 * Description: Displays saved trip details, route,
 * driving statistics, and driving score.
 * User Stories: US07, US09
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
import { useTripScore } from '../hooks/useTripScore';

import {
  formatTripDistance,
  formatTripDuration,
  type TripHistoryItem,
} from '../services/TripHistoryService';

import {
  calculateTripStatistics,
} from '../services/TripStatisticsService';

import {
  loadSavedTripScoreAnalysis,
} from '../services/SavedTripScoreAnalysisService';

import type {
  LocationSample,
} from '../services/TripLocationTracker';

type TripDetailsScreenProps = {
  trip: TripHistoryItem;
  samples?: LocationSample[];
  isLoadingSamples?: boolean;
  samplesError?: string | null;
  onRetrySamples?: () => void;
  onBack: () => void;
  onCompare?: () => void;
};

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  background: '#F5F7FA',
  white: '#FFFFFF',
  gray: '#667085',
  border: '#E4E7EC',
  green: '#34845D',
  red: '#B3261E',
};

function validMeasurement(
  value: number | null | undefined,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0
  );
}

function formatDate(
  value: string | null,
): string {
  if (!value) {
    return 'Unavailable';
  }

  const date = new Date(value);

  return Number.isFinite(date.getTime())
    ? date.toLocaleString()
    : 'Unavailable';
}

function formatSpeed(
  speed: number | null,
): string {
  return validMeasurement(speed)
    ? `${speed.toFixed(1)} km/h`
    : 'Unavailable';
}

function TripDetailsScreen({
  trip,
  samples = [],
  isLoadingSamples = false,
  samplesError = null,
  onRetrySamples,
  onBack,
  onCompare,
}: TripDetailsScreenProps) {

  // US09: Load the real score for this saved trip.
  const {
    state: scoreState,
    retry: retryScore,
  } = useTripScore(
    trip.id,
    loadSavedTripScoreAnalysis,
  );

  const statistics =
    calculateTripStatistics(samples);

  const samplesAvailable =
    !isLoadingSamples && !samplesError;

  const distance =
    validMeasurement(trip.distanceKm)
      ? trip.distanceKm
      : samplesAvailable &&
          statistics.totalSamples >= 2
        ? statistics.distanceKm
        : null;

  const minutes =
    validMeasurement(trip.durationSeconds)
      ? Math.floor(
          trip.durationSeconds / 60,
        )
      : null;

  const duration =
    minutes === null
      ? formatTripDuration(
          trip.startedAt,
          trip.endedAt,
        )
      : `${Math.floor(minutes / 60)}h ${
          minutes % 60
        }m`;

  const recordingStatus =
    trip.recordingStatus === 'incomplete' ||
    !trip.endedAt
      ? 'Incomplete'
      : trip.recordingStatus === 'stopped'
        ? 'Completed'
        : 'Unknown';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="trip-details-screen"
    >

      {/* Header */}

      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          YOUR JOURNEYS / TRIP ANALYSIS
        </Text>

        <Text style={styles.title}>
          Trip details
        </Text>

        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          style={styles.backButton}
          testID="back-to-history"
        >
          <Text style={styles.backText}>
            ‹ Back to history
          </Text>
        </Pressable>
      </View>

      {/* Selected trip */}

      <View style={styles.tripSelector}>
        <Text style={styles.tripSelectorText}>
          {formatDate(trip.startedAt)}
        </Text>
      </View>

      {/* GPS Route */}

      <View style={styles.routeCard}>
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
                <Text style={styles.retryText}>
                  Retry
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <TripRoute samples={samples} />
        )}
      </View>

      {/* Compact Trip Statistics */}

      <View
        style={styles.card}
        testID="driving-statistics"
      >
        <Text style={styles.sectionTitle}>
          Trip statistics
        </Text>

        <View style={styles.statRow}>
          <Text style={styles.statLabel}>
            Distance
          </Text>

          <Text
            style={styles.statValue}
            testID="trip-distance"
          >
            {formatTripDistance(distance)}
          </Text>
        </View>

        <View style={styles.statRow}>
          <Text style={styles.statLabel}>
            Duration
          </Text>

          <Text
            style={styles.statValue}
            testID="trip-duration"
          >
            {duration}
          </Text>
        </View>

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
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>
                Average Recorded Speed
              </Text>

              <Text style={styles.statValue}>
                {formatSpeed(
                  statistics.averageSpeedKmh,
                )}
              </Text>
            </View>

            <View style={styles.statRow}>
              <Text style={styles.statLabel}>
                Maximum Speed
              </Text>

              <Text style={styles.statValue}>
                {formatSpeed(
                  statistics.maximumSpeedKmh,
                )}
              </Text>
            </View>

            <View style={styles.statRow}>
              <Text style={styles.statLabel}>
                GPS Samples Recorded
              </Text>

              <Text style={styles.statValue}>
                {statistics.totalSamples}
              </Text>
            </View>

            {statistics.totalSamples === 0 && (
              <Text style={styles.placeholder}>
                No GPS measurements available.
              </Text>
            )}
          </>
        )}
      </View>

      {/* US09: Driving Score */}

      <TripScoreBreakdown
        state={scoreState}
        onRetry={retryScore}
      />

      {/* Recording Information */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Recording information
        </Text>

        <Text style={styles.label}>
          Start Time
        </Text>

        <Text style={styles.value}>
          {formatDate(trip.startedAt)}
        </Text>

        <Text style={styles.label}>
          End Time
        </Text>

        <Text style={styles.value}>
          {formatDate(trip.endedAt)}
        </Text>

        <Text style={styles.label}>
          Save Status
        </Text>

        <Text style={styles.savedText}>
          Saved
        </Text>

        <Text style={styles.label}>
          Recording Status
        </Text>

        <Text
          style={
            recordingStatus === 'Completed'
              ? styles.savedText
              : styles.value
          }
          testID="recording-status"
        >
          {recordingStatus}
        </Text>
      </View>

      {/* US10: Trip Comparison */}
      {/* Display when the parent provides navigation. */}

      {onCompare && (
        <Pressable
          style={styles.compareButton}
          onPress={onCompare}
          accessibilityRole="button"
          testID="compare-with-another-trip"
        >
          <Text style={styles.compareButtonText}>
            Compare with another trip
          </Text>
        </Pressable>
      )}

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 48,
  },

  header: {
    marginBottom: 22,
  },

  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.gray,
    letterSpacing: 0.5,
    marginBottom: 12,
  },

  title: {
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.navy,
    marginBottom: 12,
  },

  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },

  backText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '600',
  },

  tripSelector: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 17,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 16,
  },

  tripSelectorText: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
  },

  routeCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 16,
  },

  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    gap: 12,
  },

  statLabel: {
    color: COLORS.gray,
    fontSize: 14,
    flex: 1,
  },

  statValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },

  label: {
    color: COLORS.gray,
    fontSize: 14,
    marginTop: 12,
  },

  value: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 4,
  },

  savedText: {
    color: COLORS.green,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },

  placeholder: {
    color: COLORS.gray,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 18,
  },

  errorText: {
    color: COLORS.red,
    fontSize: 14,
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
    fontSize: 15,
    fontWeight: '700',
  },

  compareButton: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 6,
  },

  compareButtonText: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
  },
});

export default TripDetailsScreen;
