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
  green: '#408565',
  red: '#B42318',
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

function formatShortDate(
  value: string,
): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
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

function formatSpeed(
  speed: number | null,
): string {
  return validMeasurement(speed)
    ? `${speed.toFixed(1)} km/h`
    : 'Unavailable';
}

function formatDetailedDuration(
  trip: TripHistoryItem,
): string {
  const seconds =
    validMeasurement(trip.durationSeconds)
      ? Math.floor(trip.durationSeconds)
      : trip.endedAt
        ? Math.floor(
            (new Date(trip.endedAt).getTime() -
              new Date(trip.startedAt).getTime()) /
              1000,
          )
        : null;

  if (
    seconds === null ||
    !Number.isFinite(seconds) ||
    seconds < 0
  ) {
    return 'Unavailable';
  }

  if (seconds < 60) {
    return `${seconds}s`;
  }

  const hours = Math.floor(seconds / 3600);

  const minutes = Math.floor(
    (seconds % 3600) / 60,
  );

  const remainingSeconds = seconds % 60;

  if (remainingSeconds === 0) {
    return validMeasurement(trip.durationSeconds)
      ? `${hours}h ${minutes}m`
      : formatTripDuration(
          trip.startedAt,
          trip.endedAt,
        );
  }

  return hours > 0
    ? `${hours}h ${minutes}m ${remainingSeconds}s`
    : `${minutes}m ${remainingSeconds}s`;
}

type StatRowProps = {
  label: string;
  value: string;
  testID?: string;
  highlighted?: boolean;
};

function StatRow({
  label,
  value,
  testID,
  highlighted = false,
}: StatRowProps) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>
        {label}
      </Text>

      <Text
        style={[
          styles.statValue,
          highlighted && styles.savedText,
        ]}
        testID={testID}
      >
        {value}
      </Text>
    </View>
  );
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

  const duration =
    formatDetailedDuration(trip);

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
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      stickyHeaderIndices={[0]}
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
            ‹ Back to dashboard
          </Text>
        </Pressable>
      </View>

      <View style={styles.content}>
        {/* Selected trip */}

        <View style={styles.tripSelector}>
          <Text style={styles.tripSelectorText}>
            {formatShortDate(trip.startedAt)}
          </Text>
        </View>

        {/* GPS route */}

        <View style={styles.routeCard}>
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

        {/* Compact trip statistics */}

        <View
          style={styles.card}
          testID="driving-statistics"
        >
          <StatRow
            label="Distance"
            value={formatTripDistance(distance)}
            testID="trip-distance"
          />

          <StatRow
            label="Duration"
            value={duration}
            testID="trip-duration"
          />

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
              <StatRow
                label="Average recorded speed"
                value={formatSpeed(
                  statistics.averageSpeedKmh,
                )}
              />

              <StatRow
                label="Maximum speed"
                value={formatSpeed(
                  statistics.maximumSpeedKmh,
                )}
              />

              <StatRow
                label="GPS samples"
                value={String(
                  statistics.totalSamples,
                )}
              />

              {statistics.totalSamples === 0 && (
                <Text style={styles.notice}>
                  No GPS measurements available.
                </Text>
              )}
            </>
          )}
        </View>

        {/* Driving score */}

        <TripScoreBreakdown
          state={scoreState}
          onRetry={retryScore}
        />

        {/* Compare trips */}

        {onCompare && (
          <Pressable
            style={({ pressed }) => [
              styles.compareButton,
              pressed && styles.pressedButton,
            ]}
            onPress={onCompare}
            accessibilityRole="button"
            testID="compare-with-another-trip"
          >
            <Text style={styles.compareButtonText}>
              Compare with another trip
            </Text>
          </Pressable>
        )}

        {/* Recording information */}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Recording information
          </Text>

          <Text style={styles.infoLabel}>
            Start Time
          </Text>

          <Text style={styles.infoValue}>
            {formatDate(trip.startedAt)}
          </Text>

          <Text style={styles.infoLabel}>
            End Time
          </Text>

          <Text style={styles.infoValue}>
            {formatDate(trip.endedAt)}
          </Text>

          <View style={styles.divider} />

          <StatRow
            label="Save Status"
            value="Saved"
            highlighted
          />

          <StatRow
            label="Recording Status"
            value={recordingStatus}
            highlighted={
              recordingStatus === 'Completed'
            }
            testID="recording-status"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    paddingBottom: 24,
  },

  header: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
  },

  eyebrow: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.gray,
    letterSpacing: 0.5,
    marginBottom: 10,
  },

  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: -0.8,
    marginBottom: 8,
  },

  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
  },

  backText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },

  tripSelector: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    minHeight: 46,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },

  tripSelectorText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
  },

  routeCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
  },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 12,
  },

  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 12,
  },

  statLabel: {
    color: COLORS.gray,
    fontSize: 13,
    flex: 1,
  },

  statValue: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },

  infoLabel: {
    color: COLORS.gray,
    fontSize: 12,
    marginTop: 8,
  },

  infoValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 6,
  },

  savedText: {
    color: COLORS.green,
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 8,
  },

  notice: {
    color: COLORS.gray,
    fontSize: 12,
    textAlign: 'center',
    paddingTop: 12,
  },

  placeholder: {
    color: COLORS.gray,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 18,
  },

  errorText: {
    color: COLORS.red,
    fontSize: 13,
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
    fontSize: 14,
    fontWeight: '700',
  },

  compareButton: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 12,
  },

  compareButtonText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  pressedButton: {
    opacity: 0.8,
  },
});

export default TripDetailsScreen;