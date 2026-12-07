
import React, { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { PROFESSOR_TEST_TRIP_CSV } from '../generated/ProfessorTestTrip';
import { parseTestTripCsv } from '../services/TestTripCsvParser';
import { EventDetectionService } from '../services/EventDetectionService';
import {
  calculateTripScore,
  type TripEventAnalysis,
} from '../services/TripScoreCalculator';
import TripScoreBreakdown from '../components/TripScoreBreakdown';

type Props = {
  onBack: () => void;
};

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  background: '#F5F7FA',
  gray: '#667085',
  border: '#E4E7EC',
  warningBackground: '#FFF4D6',
  warningText: '#7A5B00',
  red: '#B3261E',
};

function formatDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);

  return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export default function TestTripSimulationScreen({
  onBack,
}: Props) {
  const simulation = useMemo(() => {
    try {
      // Parse the professor's recorded GPS data.
      const trip = parseTestTripCsv(
        PROFESSOR_TEST_TRIP_CSV,
      );

      // Analyze the measurements without using live GPS.
      const detector = new EventDetectionService();
      const events = detector.detectEvents(trip.samples);

      const speedingCount = events.filter(
        event => event.eventType === 'speeding',
      ).length;

      const brakingCount = events.filter(
        event => event.eventType === 'harsh_braking',
      ).length;

      const accelerationCount = events.filter(
        event => event.eventType === 'rapid_acceleration',
      ).length;

      const maximumSpeedKmh = Math.max(
        0,
        ...trip.samples.map(
          sample =>
            (sample.speedMetersPerSecond ?? 0) * 3.6,
        ),
      );

      const validAccelerationCount = trip.samples.filter(
        sample =>
          sample.accelerationMetersPerSecondSquared !== null &&
          Number.isFinite(
            sample.accelerationMetersPerSecondSquared,
          ),
      ).length;

      const speedLimitsAvailable =
        trip.samples.length >= 2 &&
        trip.samples.every(
          sample =>
            sample.roadSpeedLimitKmh !== null &&
            sample.roadSpeedLimitKmh > 0 &&
            typeof sample.speedLimitSource === 'string' &&
            sample.speedLimitSource.trim().length > 0,
        );

      const sufficientData = trip.samples.length >= 2;

      // Convert detected events into Jacob's scoring input.
      const analysis: TripEventAnalysis = {
        speeding:
          sufficientData && speedLimitsAvailable
            ? {
                status: 'completed',
                eventCount: speedingCount,
              }
            : { status: 'insufficientData' },

        harshBraking:
          sufficientData && validAccelerationCount > 0
            ? {
                status: 'completed',
                eventCount: brakingCount,
              }
            : { status: 'insufficientData' },

        rapidAcceleration:
          sufficientData && validAccelerationCount > 0
            ? {
                status: 'completed',
                eventCount: accelerationCount,
              }
            : { status: 'insufficientData' },
      };

      const score = calculateTripScore(analysis);

      return {
        success: true as const,
        trip,
        events,
        speedingCount,
        brakingCount,
        accelerationCount,
        maximumSpeedKmh,
        speedLimitsAvailable,
        score,
      };
    } catch (error) {
      return {
        success: false as const,
        error:
          error instanceof Error
            ? error.message
            : 'Unable to analyze test trip.',
      };
    }
  }, []);

  const backButton = (
    <Pressable
      style={styles.backButton}
      accessibilityRole="button"
      testID="simulation-back-button"
      onPress={onBack}
    >
      <Text style={styles.backButtonText}>
        Return to Dashboard
      </Text>
    </Pressable>
  );

  if (!simulation.success) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>
          Test Trip Failed
        </Text>

        <Text style={styles.errorText}>
          {simulation.error}
        </Text>

        {backButton}
      </View>
    );
  }

  const {
    trip,
    events,
    speedingCount,
    brakingCount,
    accelerationCount,
    maximumSpeedKmh,
    speedLimitsAvailable,
    score,
  } = simulation;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="test-trip-simulation-screen"
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          SIMULATION MODE
        </Text>

        <Text style={styles.title}>
          Test Trip Results
        </Text>

        <Text style={styles.subtitle}>
          Professor-provided GPS test data
        </Text>
      </View>

      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>
          Safe Simulation
        </Text>

        <Text style={styles.noticeText}>
          This trip is analyzed locally. No live GPS
          tracking is started and no test measurements
          are uploaded to Supabase.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Trip Summary
        </Text>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            Original GPS Readings
          </Text>
          <Text style={styles.detailValue}>
            {trip.originalRows}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            Valid Unique Readings
          </Text>
          <Text style={styles.detailValue}>
            {trip.samples.length}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            Duplicate Timestamps
          </Text>
          <Text style={styles.detailValue}>
            {trip.duplicateTimestamps}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            Trip Duration
          </Text>
          <Text style={styles.detailValue}>
            {formatDuration(
              trip.endedAt - trip.startedAt,
            )}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            Maximum Recorded Speed
          </Text>
          <Text style={styles.detailValue}>
            {maximumSpeedKmh.toFixed(1)} km/h
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Driving Events
        </Text>

        <View style={styles.eventRow}>
          <View style={styles.eventItem}>
            <Text style={styles.eventNumber}>
              {speedingCount}
            </Text>
            <Text style={styles.eventLabel}>
              Speeding
            </Text>
          </View>

          <View style={styles.eventItem}>
            <Text style={styles.eventNumber}>
              {brakingCount}
            </Text>
            <Text style={styles.eventLabel}>
              Harsh Braking
            </Text>
          </View>

          <View style={styles.eventItem}>
            <Text style={styles.eventNumber}>
              {accelerationCount}
            </Text>
            <Text style={styles.eventLabel}>
              Rapid Acceleration
            </Text>
          </View>
        </View>

        <Text style={styles.muted}>
          {events.length === 0
            ? 'No driving events detected with the available measurements.'
            : `${events.length} driving events detected.`}
        </Text>
      </View>

      {!speedLimitsAvailable && (
        <View style={styles.warning}>
          <Text style={styles.warningTitle}>
            Speed Limit Data Unavailable
          </Text>

          <Text style={styles.warningText}>
            The professor's CSV contains vehicle
            speeds but no road speed limits.
            Speeding cannot be evaluated reliably.
            The speeding count of zero does not mean
            the trip was free of speeding.
          </Text>
        </View>
      )}

      <TripScoreBreakdown
        state={{
          status: 'loaded',
          result: score,
        }}
      />

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Analysis Summary
        </Text>

        <Text style={styles.muted}>
          The GPS measurements have been processed
          using our existing driving event detector
          and provisional scoring rules.
        </Text>

        <Text style={styles.muted}>
          {score.status === 'scored'
            ? `Calculated score: ${score.totalScore} out of 100.`
            : 'A complete numerical driving score is unavailable until all required event categories can be evaluated.'}
        </Text>
      </View>

      {backButton}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  header: {
    marginTop: 20,
    marginBottom: 20,
  },
  eyebrow: {
    color: COLORS.orange,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.navy,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.gray,
    marginTop: 6,
  },
  notice: {
    backgroundColor: '#E8F0FF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 18,
  },
  noticeTitle: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  noticeText: {
    fontSize: 13,
    color: COLORS.navy,
    lineHeight: 20,
  },
  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 18,
    marginBottom: 18,
  },
  sectionTitle: {
    color: COLORS.navy,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  detailLabel: {
    flex: 1,
    color: COLORS.gray,
    fontSize: 14,
  },
  detailValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },
  eventRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  eventItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: COLORS.background,
    borderRadius: 10,
  },
  eventNumber: {
    color: COLORS.orange,
    fontSize: 26,
    fontWeight: '800',
  },
  eventLabel: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 6,
  },
  muted: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 8,
  },
  warning: {
    backgroundColor: COLORS.warningBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 18,
  },
  warningTitle: {
    color: COLORS.warningText,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  warningText: {
    color: COLORS.warningText,
    fontSize: 13,
    lineHeight: 20,
  },
  backButton: {
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  backButtonText: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },
  errorTitle: {
    color: COLORS.red,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  errorText: {
    color: COLORS.gray,
    fontSize: 14,
    marginBottom: 20,
  },
});

