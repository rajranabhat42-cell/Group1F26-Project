/**
 * File Name: TestTripSimulationScreen.tsx
 * Project: Mobile Driver Analytics System
 * Description: Analyzes professor-provided GPS data
 * without recording or saving a real driver trip.
 */

import React, {
  useMemo,
  useRef,
  useEffect,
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
  PROFESSOR_TEST_TRIP_CSV,
} from '../generated/ProfessorTestTrip';

import {
  analyzeTestTrip,
} from '../services/TestTripSimulationService';

import {
  lookupSpeedLimits,
  type SpeedLimitMatches,
} from '../services/SpeedLimitLookupService';

import TripRoute from '../components/TripRoute';
import TripScoreBreakdown from '../components/TripScoreBreakdown';

type Props = {
  onBack: () => void;
};

type LookupStatus =
  | 'idle'
  | 'loading'
  | 'completed'
  | 'failed';

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  background: '#F5F7FA',
  gray: '#667085',
  border: '#E4E7EC',
  green: '#15803D',
  warningBackground: '#FFF4D6',
  warningText: '#7A5B00',
  red: '#B3261E',
};

function formatDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${remainingSeconds}s`;
  }

  return `${minutes}m ${String(
    remainingSeconds,
  ).padStart(2, '0')}s`;
}

function formatSpeed(value: number | null): string {
  return value !== null && Number.isFinite(value)
    ? `${value.toFixed(1)} km/h`
    : 'Unavailable';
}

type DetailRowProps = {
  label: string;
  value: string;
};

function DetailRow({
  label,
  value,
}: DetailRowProps) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>
        {label}
      </Text>

      <Text style={styles.detailValue}>
        {value}
      </Text>
    </View>
  );
}

export default function TestTripSimulationScreen({
  onBack,
}: Props) {
  const [speedLimits, setSpeedLimits] =
    useState<SpeedLimitMatches>(new Map());

  const [lookupStatus, setLookupStatus] =
    useState<LookupStatus>('idle');

  const [lookupError, setLookupError] =
    useState<string | null>(null);

  const mounted = useRef(true);
  const lookupInProgress = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  const simulation = useMemo(() => {
    try {
      const result = analyzeTestTrip(
        PROFESSOR_TEST_TRIP_CSV,
        speedLimits,
      );

      return {
        success: true as const,
        result,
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
  }, [speedLimits]);

  async function analyzeRoadSpeedLimits() {
    if (
      !simulation.success ||
      lookupInProgress.current
    ) {
      return;
    }

    lookupInProgress.current = true;

    setLookupStatus('loading');
    setLookupError(null);

    try {
      const matches = await lookupSpeedLimits(
        simulation.result.samples,
        {
          allowUnknownAccuracy: true,
        },
      );

      if (!mounted.current) {
        return;
      }

      setSpeedLimits(matches);

      const matchedCount = [...matches.values()]
        .filter(limit => limit !== null)
        .length;

      if (matchedCount === 0) {
        setLookupStatus('failed');

        setLookupError(
          'No usable road speed limits were returned. Check your connection and try again.',
        );
      } else {
        setLookupStatus('completed');
      }
    } catch (error) {
      if (mounted.current) {
        setLookupStatus('failed');

        setLookupError(
          error instanceof Error
            ? error.message
            : 'Road speed limit lookup failed.',
        );
      }
    } finally {
      lookupInProgress.current = false;
    }
  }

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
    samples,
    statistics,
    events,
    speedingCount,
    brakingCount,
    accelerationCount,
    matchedSamples,
    unmatchedSamples,
    speedingComplete,
    accelerationComplete,
    coveragePercent,
    knownSpeedingDeduction,
    score,
    provisionalScore,
  } = simulation.result;

  const lookupLoading =
    lookupStatus === 'loading';

  const averageTravelSpeed =
    statistics.durationSeconds > 0
      ? statistics.distanceKm /
        (statistics.durationSeconds / 3600)
      : null;

  const displayedProvisionalScore =
    provisionalScore?.status === 'scored'
      ? provisionalScore
      : null;

  const summaryMessage =
    score.status === 'scored'
      ? `Calculated driving score: ${score.totalScore} out of 100.`
      : displayedProvisionalScore !== null
        ? `Provisional driving score: ${displayedProvisionalScore.totalScore} out of 100. The maximum speeding deduction has already been reached.`
        : 'A complete numerical driving score is currently unavailable.';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="test-trip-simulation-screen"
    >
      {/* Header */}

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

      {/* Simulation notice */}

      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>
          Safe Simulation
        </Text>

        <Text style={styles.noticeText}>
          No live GPS tracking is started. Test
          measurements are not saved to Supabase.
          Road speed limit analysis sends route
          coordinates to an external mapping service
          only when requested.
        </Text>
      </View>

      {/* Trip overview */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Trip Summary
        </Text>

        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text
              style={styles.metricValue}
              testID="simulation-distance"
            >
              {statistics.distanceKm.toFixed(2)}
            </Text>

            <Text style={styles.metricLabel}>
              Distance (km)
            </Text>
          </View>

          <View style={styles.metric}>
            <Text
              style={styles.metricValue}
              testID="simulation-duration"
            >
              {formatDuration(
                trip.endedAt - trip.startedAt,
              )}
            </Text>

            <Text style={styles.metricLabel}>
              Duration
            </Text>
          </View>
        </View>

        <DetailRow
          label="Trip Date"
          value={new Date(
            trip.startedAt,
          ).toLocaleDateString()}
        />

        <DetailRow
          label="Start Time"
          value={new Date(
            trip.startedAt,
          ).toLocaleTimeString()}
        />

        <DetailRow
          label="End Time"
          value={new Date(
            trip.endedAt,
          ).toLocaleTimeString()}
        />

        <DetailRow
          label="Average Recorded Speed"
          value={formatSpeed(
            statistics.averageSpeedKmh,
          )}
        />

        <DetailRow
          label="Average Travel Speed"
          value={formatSpeed(
            averageTravelSpeed,
          )}
        />

        <DetailRow
          label="Maximum Recorded Speed"
          value={formatSpeed(
            statistics.maximumSpeedKmh,
          )}
        />
      </View>

      {/* Recorded route */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Recorded Route
        </Text>

        <TripRoute samples={samples} />

        <Text style={styles.muted}>
          Route reconstructed from the GPS
          coordinates contained in the CSV file.
        </Text>
      </View>

      {/* Data quality */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          GPS Data Quality
        </Text>

        <DetailRow
          label="Original GPS Readings"
          value={String(trip.originalRows)}
        />

        <DetailRow
          label="Valid Unique Readings"
          value={String(samples.length)}
        />

        <DetailRow
          label="Duplicate Timestamps"
          value={String(
            trip.duplicateTimestamps,
          )}
        />

        <DetailRow
          label="GPS Accuracy"
          value="Not provided"
        />

        <DetailRow
          label="Acceleration Analysis"
          value={
            accelerationComplete
              ? 'Complete'
              : 'Insufficient data'
          }
        />

        <Text style={styles.muted}>
          Duplicate timestamps are consolidated
          before calculating acceleration and
          driving events.
        </Text>
      </View>

      {/* Road speed limits */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Road Speed Limit Analysis
        </Text>

        <Text style={styles.muted}>
          Road speed limits are estimated using
          OpenStreetMap data through the Valhalla
          mapping service.
        </Text>

        <View style={styles.coverageHeader}>
          <Text style={styles.detailLabel}>
            Speed Limit Coverage
          </Text>

          <Text
            style={styles.coverageValue}
            testID="simulation-coverage"
          >
            {coveragePercent.toFixed(1)}%
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${coveragePercent}%`,
              },
            ]}
          />
        </View>

        <DetailRow
          label="Matched Readings"
          value={String(matchedSamples)}
        />

        <DetailRow
          label="Unmatched Readings"
          value={String(unmatchedSamples)}
        />

        <DetailRow
          label="Lookup Status"
          value={
            lookupStatus === 'idle'
              ? 'Not started'
              : lookupStatus === 'loading'
                ? 'Analyzing'
                : lookupStatus === 'completed'
                  ? 'Completed'
                  : 'Unavailable'
          }
        />

        <Pressable
          style={[
            styles.primaryButton,
            lookupLoading &&
              styles.disabledButton,
          ]}
          accessibilityRole="button"
          testID="analyze-speed-limits"
          disabled={lookupLoading}
          onPress={analyzeRoadSpeedLimits}
        >
          {lookupLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator
                size="small"
                color={COLORS.white}
              />

              <Text style={styles.primaryButtonText}>
                Analyzing Road Speed Limits...
              </Text>
            </View>
          ) : (
            <Text style={styles.primaryButtonText}>
              {lookupStatus === 'idle'
                ? 'Analyze Road Speed Limits'
                : 'Retry Road Speed Limit Analysis'}
            </Text>
          )}
        </Pressable>

        {lookupError && (
          <Text
            style={styles.errorText}
            testID="simulation-lookup-error"
          >
            {lookupError}
          </Text>
        )}

        <Text style={styles.disclaimer}>
          GPS accuracy was not supplied in the CSV.
          Map matches are estimates, and current
          road speed limits may differ from those
          in effect when the trip was recorded.
        </Text>
      </View>

      {/* Detected events */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Driving Events
        </Text>

        <View style={styles.eventRow}>
          <View style={styles.eventItem}>
            <Text
              style={styles.eventNumber}
              testID="simulation-speeding-count"
            >
              {matchedSamples > 0
                ? speedingCount
                : '—'}
            </Text>

            <Text style={styles.eventLabel}>
              Speeding
            </Text>

            {!speedingComplete && (
              <Text style={styles.partialLabel}>
                {matchedSamples > 0
                  ? 'Partial'
                  : 'Unknown'}
              </Text>
            )}
          </View>

          <View style={styles.eventItem}>
            <Text
              style={styles.eventNumber}
              testID="simulation-braking-count"
            >
              {accelerationComplete
                ? brakingCount
                : '—'}
            </Text>

            <Text style={styles.eventLabel}>
              Harsh Braking
            </Text>
          </View>

          <View style={styles.eventItem}>
            <Text
              style={styles.eventNumber}
              testID="simulation-acceleration-count"
            >
              {accelerationComplete
                ? accelerationCount
                : '—'}
            </Text>

            <Text style={styles.eventLabel}>
              Rapid Acceleration
            </Text>
          </View>
        </View>

        <Text style={styles.muted}>
          {events.length === 0
            ? 'No driving events detected within the available measurements.'
            : `${events.length} driving event measurements detected.`}
        </Text>

        {events.slice(0, 10).map(
          (event, index) => (
            <View
              key={`${event.sequenceNo}-${event.eventType}-${index}`}
              style={styles.eventDetail}
            >
              <Text style={styles.eventDetailTitle}>
                {event.eventType === 'speeding'
                  ? 'Speeding'
                  : event.eventType ===
                    'harsh_braking'
                    ? 'Harsh Braking'
                    : 'Rapid Acceleration'}
              </Text>

              <Text style={styles.muted}>
                {new Date(
                  event.timestamp,
                ).toLocaleTimeString()}
              </Text>

              <DetailRow
                label="Measured Value"
                value={`${event.measuredValue.toFixed(
                  2,
                )} ${event.unit}`}
              />

              <DetailRow
                label="Detection Threshold"
                value={`${event.threshold} ${event.unit}`}
              />

              {event.speedLimitKmh !== null && (
                <DetailRow
                  label="Estimated Road Limit"
                  value={`${event.speedLimitKmh} km/h`}
                />
              )}
            </View>
          ),
        )}

        {events.length > 10 && (
          <Text style={styles.muted}>
            Showing the first 10 of {events.length}{' '}
            detected event measurements.
          </Text>
        )}
      </View>

      {/* Missing data warning */}

      {!speedingComplete && (
        <View style={styles.warning}>
          <Text style={styles.warningTitle}>
            Incomplete Speed Limit Coverage
          </Text>

          <Text style={styles.warningText}>
            {displayedProvisionalScore !== null
              ? 'Some road speed limits remain unavailable. However, the detected speeding measurements have already reached the maximum speeding deduction, allowing a provisional score to be calculated.'
              : 'A complete driving score requires sufficient measurements for all three event categories. Missing road speed limits cannot be interpreted as safe driving.'}
          </Text>
        </View>
      )}

      {/* Driving score */}

      {displayedProvisionalScore !== null ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Provisional Driving Score
          </Text>

          <View style={styles.scoreContainer}>
            <Text
              style={styles.provisionalScoreValue}
              testID="simulation-provisional-score"
            >
              {displayedProvisionalScore.totalScore}/100
            </Text>

            <Text style={styles.scoreStatus}>
              PROVISIONAL RESULT
            </Text>
          </View>

          <View style={styles.scoreProgressTrack}>
            <View
              style={[
                styles.scoreProgressFill,
                {
                  width: `${displayedProvisionalScore.totalScore}%`,
                },
              ]}
            />
          </View>

          <DetailRow
            label="Starting Score"
            value="100"
          />

          <DetailRow
            label="Speeding Deduction"
            value={`-${knownSpeedingDeduction}`}
          />

          <DetailRow
            label="Harsh Braking Deduction"
            value={String(
              -Math.min(brakingCount * 4, 30),
            )}
          />

          <DetailRow
            label="Rapid Acceleration Deduction"
            value={String(
              -Math.min(accelerationCount * 3, 30),
            )}
          />

          <DetailRow
            label="Speed Limit Coverage"
            value={`${coveragePercent.toFixed(1)}%`}
          />

          <DetailRow
            label="Scoring Rules"
            value="score-v1"
          />

          <View style={styles.warning}>
            <Text style={styles.warningTitle}>
              Maximum Speeding Deduction Reached
            </Text>

            <Text style={styles.warningText}>
              The detected speeding measurements have
              already reached the maximum speeding
              deduction of 40 points. Additional
              speeding measurements cannot reduce
              the score further under score-v1.
            </Text>
          </View>

          <Text style={styles.disclaimer}>
            This provisional simulation score is
            conditional on the validity of the
            estimated road speed limits. It does not
            indicate complete speed limit coverage.
          </Text>
        </View>
      ) : (
        <TripScoreBreakdown
          state={{
            status: 'loaded',
            result: score,
          }}
        />
      )}

      {/* Final summary */}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Analysis Summary
        </Text>

        <Text style={styles.muted}>
          This simulation uses the same event
          detector and score-v1 rules as saved
          driver trips.
        </Text>

        <Text
          style={styles.summaryText}
          testID="simulation-score-summary"
        >
          {summaryMessage}
        </Text>

        {displayedProvisionalScore !== null && (
          <Text style={styles.muted}>
            Road speed limits were available for{' '}
            {matchedSamples} of {samples.length}{' '}
            measurements. The remaining{' '}
            {unmatchedSamples} measurements
            were not evaluated for speeding.
          </Text>
        )}

        <Text style={styles.disclaimer}>
          Results are intended for academic
          demonstration and do not represent a
          certified insurance risk assessment.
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

  metricsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },

  metric: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 15,
    borderRadius: 10,
  },

  metricValue: {
    color: COLORS.navy,
    fontSize: 23,
    fontWeight: '800',
  },

  metricLabel: {
    color: COLORS.gray,
    fontSize: 12,
    marginTop: 5,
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

  coverageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },

  coverageValue: {
    color: COLORS.navy,
    fontSize: 18,
    fontWeight: '800',
  },

  progressTrack: {
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 20,
  },

  progressFill: {
    height: 9,
    backgroundColor: COLORS.orange,
    borderRadius: 5,
  },

  primaryButton: {
    backgroundColor: COLORS.navy,
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginTop: 8,
  },

  primaryButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },

  disabledButton: {
    opacity: 0.7,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  eventRow: {
    flexDirection: 'row',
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

  partialLabel: {
    color: COLORS.warningText,
    fontSize: 10,
    marginTop: 5,
  },

  eventDetail: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 14,
    marginTop: 10,
  },

  eventDetailTitle: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 5,
  },

  scoreContainer: {
    alignItems: 'center',
    paddingVertical: 20,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    marginBottom: 16,
  },

  provisionalScoreValue: {
    fontSize: 48,
    fontWeight: '800',
    color: COLORS.orange,
    textAlign: 'center',
  },

  scoreStatus: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.warningText,
    marginTop: 6,
  },

  scoreProgressTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 24,
  },

  scoreProgressFill: {
    height: 10,
    backgroundColor: COLORS.orange,
    borderRadius: 5,
  },

  muted: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 8,
  },

  disclaimer: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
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

  summaryText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    marginBottom: 12,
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
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
    marginBottom: 8,
  },
});