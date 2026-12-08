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
  green: '#408565',
  greenLight: '#E7F3EC',
  warningBackground: '#FFF4D6',
  warningText: '#92651C',
  red: '#B42318',
  lightText: '#D0D5DD',
  darkBorder: '#45536A',
  lightGreen: '#77D4A5',
  lightOrange: '#FFB36B',
  lightRed: '#FCA5A5',
};

const RING_SIZE = 112;
const RING_RADIUS = 48;
const RING_SEGMENTS = 120;

function formatDuration(
  milliseconds: number,
): string {
  const seconds = Math.floor(
    milliseconds / 1000,
  );

  const hours = Math.floor(
    seconds / 3600,
  );

  const minutes = Math.floor(
    (seconds % 3600) / 60,
  );

  const remainingSeconds =
    seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${remainingSeconds}s`;
  }

  if (seconds < 60) {
    return `${seconds}s`;
  }

  return `${minutes}m ${String(
    remainingSeconds,
  ).padStart(2, '0')}s`;
}

function formatSpeed(
  value: number | null,
): string {
  return value !== null &&
    Number.isFinite(value)
    ? `${value.toFixed(1)} km/h`
    : '—';
}

function formatSpeedValue(
  value: number | null,
): string {
  return value !== null &&
    Number.isFinite(value)
    ? value.toFixed(1)
    : '—';
}

function formatDate(
  timestamp: number,
): string {
  return new Date(
    timestamp,
  ).toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    },
  );
}

function formatTime(
  timestamp: number,
  includeSeconds = false,
): string {
  return new Date(
    timestamp,
  ).toLocaleTimeString(
    'en-GB',
    {
      hour: '2-digit',
      minute: '2-digit',
      ...(includeSeconds
        ? {
            second: '2-digit' as const,
          }
        : {}),
    },
  );
}

function formatDeduction(
  value: number,
): string {
  return value === 0
    ? '0'
    : `−${value}`;
}

function getRingColor(
  score: number,
): string {
  if (score >= 80) {
    return COLORS.lightGreen;
  }

  if (score >= 60) {
    return COLORS.orange;
  }

  return COLORS.lightRed;
}

type DetailRowProps = {
  label: string;
  value: string;
  dark?: boolean;
  highlighted?: boolean;
};

function DetailRow({
  label,
  value,
  dark = false,
  highlighted = false,
}: DetailRowProps) {
  return (
    <View style={styles.detailRow}>
      <Text
        style={[
          styles.detailLabel,
          dark && styles.darkLabel,
        ]}
      >
        {label}
      </Text>

      <Text
        style={[
          styles.detailValue,
          dark && styles.darkValue,
          highlighted &&
            styles.highlightedValue,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

type MetricTileProps = {
  label: string;
  value: string;
  testID?: string;
};

function MetricTile({
  label,
  value,
  testID,
}: MetricTileProps) {
  return (
    <View style={styles.metric}>
      <Text
        style={styles.metricValue}
        testID={testID}
      >
        {value}
      </Text>

      <Text style={styles.metricLabel}>
        {label}
      </Text>
    </View>
  );
}

type EventTileProps = {
  label: string;
  value: number | string;
  status?: string;
  testID?: string;
};

function EventTile({
  label,
  value,
  status,
  testID,
}: EventTileProps) {
  return (
    <View style={styles.eventItem}>
      <Text
        style={[
          styles.eventNumber,
          typeof value === 'number' &&
            value > 0 &&
            styles.eventNumberDetected,
        ]}
        testID={testID}
      >
        {value}
      </Text>

      <Text style={styles.eventLabel}>
        {label}
      </Text>

      {status && (
        <Text style={styles.partialLabel}>
          {status}
        </Text>
      )}
    </View>
  );
}

function ScoreRing({
  score,
  provisional = false,
}: {
  score: number | null;
  provisional?: boolean;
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
          ? 'Driving score unavailable'
          : `Driving score ${score} out of 100`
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
        <Text
          style={styles.ringScore}
          testID={provisional ? 'simulation-provisional-score' : undefined}
        >
          {score === null
            ? '—'
            : score}
        </Text>

        <Text style={styles.ringMaximum}>
          / 100
        </Text>
      </View>
    </View>
  );
}

export default function TestTripSimulationScreen({
  onBack,
}: Props) {
  const [speedLimits, setSpeedLimits] =
    useState<SpeedLimitMatches>(
      new Map(),
    );

  const [lookupStatus, setLookupStatus] =
    useState<LookupStatus>('idle');

  const [lookupError, setLookupError] =
    useState<string | null>(null);

  const [showEpisodes, setShowEpisodes] =
    useState(false);

  const [
    showMeasurements,
    setShowMeasurements,
  ] = useState(false);

  const mounted = useRef(true);

  const lookupInProgress =
    useRef(false);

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
      // External lookup is initiated only
      // by the user's explicit action.
      const matches =
        await lookupSpeedLimits(
          simulation.result.samples,
          {
            allowUnknownAccuracy: true,
          },
        );

      if (!mounted.current) {
        return;
      }

      setSpeedLimits(matches);

      const matchedCount = [
        ...matches.values(),
      ].filter(
        limit => limit !== null,
      ).length;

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
      style={({ pressed }) => [
        styles.backButton,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      testID="simulation-back-button"
      onPress={onBack}
    >
      <View style={styles.backChevron} />

      <Text style={styles.backButtonText}>
        Back to Dashboard
      </Text>
    </Pressable>
  );

  if (!simulation.success) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          {backButton}

          <Text style={styles.eyebrow}>
            SIMULATION MODE
          </Text>

          <Text style={styles.title}>
            Test Trip Results
          </Text>
        </View>

        <View style={styles.content}>
          <View style={styles.card}>
            <Text style={styles.errorTitle}>
              Test Trip Failed
            </Text>

            <Text style={styles.errorText}>
              {simulation.error}
            </Text>
          </View>
        </View>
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

    speedingEpisodes,
    speedingEpisodeCount,
    longestSpeedingEpisodeSeconds,
    maximumSpeedingExcessKmh,
    totalObservedSpeedingDurationSeconds,

    matchedSamples,
    unmatchedSamples,
    speedingComplete,
    accelerationComplete,
    coveragePercent,

    speedingCapReached,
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

  const displayedScore =
    score.status === 'scored'
      ? score
      : displayedProvisionalScore;

  const isProvisional =
    score.status !== 'scored' &&
    displayedProvisionalScore !== null;

  const numericalScore =
    displayedScore?.totalScore ?? null;


  return (
    <View
      style={styles.screen}
      testID="test-trip-simulation-screen"
    >
      {/* Fixed header */}

      <View style={styles.header}>
        {backButton}

        <Text style={styles.eyebrow}>
          SIMULATION MODE
        </Text>

        <Text style={styles.title}>
          Test Trip Results
        </Text>

        <Text style={styles.subtitle}>
          {formatDate(trip.startedAt)}
          {' · '}
          {formatTime(trip.startedAt)}
          {' – '}
          {formatTime(trip.endedAt)}
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={
          styles.content
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Driving score */}

        <View style={styles.scoreCard}>
          <Text style={styles.scoreCardTitle}>
            Driving score
          </Text>

          <View style={styles.scoreOverview}>
            <ScoreRing
              score={numericalScore}
              provisional={isProvisional}
            />

            <View style={styles.scoreDescription}>
              <View
                style={[
                  styles.scoreBadge,
                  isProvisional &&
                    styles.provisionalBadge,
                  score.status === 'scored' &&
                    styles.completeBadge,
                ]}
              >
                <Text
                  style={[
                    styles.scoreBadgeText,
                    isProvisional &&
                      styles.provisionalBadgeText,
                    score.status === 'scored' &&
                      styles.completeBadgeText,
                  ]}
                >
                  {isProvisional
                    ? 'Provisional'
                    : score.status === 'scored'
                      ? 'Analyzed'
                      : 'Insufficient data'}
                </Text>
              </View>

              <Text
                style={styles.scoreStatus}
                testID="simulation-score-summary"
              >
                {isProvisional &&
                speedingCapReached
                  ? 'Maximum speeding deduction reached'
                  : score.status === 'scored'
                    ? 'Trip analysis complete'
                    : 'Score unavailable'}
              </Text>

              <Text style={styles.scoreMessage}>
                {coveragePercent.toFixed(1)}%
                {' speed limit coverage'}
              </Text>
            </View>
          </View>

          {displayedScore && (
            <>
              <View style={styles.darkDivider} />

              <DetailRow
                label="Starting score"
                value={String(displayedScore.startingScore)}
                dark
              />

              {displayedScore.categories.map(category => (
                <DetailRow
                  key={category.category}
                  label={category.label}
                  value={formatDeduction(category.deduction)}
                  dark
                  highlighted={category.deduction > 0}
                />
              ))}
            </>
          )}
        </View>

        {/* Trip overview */}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Trip overview
          </Text>

          <View style={styles.metricsRow}>
            <MetricTile
              label="Distance (km)"
              value={statistics.distanceKm.toFixed(
                2,
              )}
              testID="simulation-distance"
            />

            <MetricTile
              label="Duration"
              value={formatDuration(
                trip.endedAt -
                  trip.startedAt,
              )}
              testID="simulation-duration"
            />
          </View>

          <View style={styles.metricsRow}>
            <MetricTile
              label="Avg. speed (km/h)"
              value={formatSpeedValue(
                statistics.averageSpeedKmh,
              )}
            />

            <MetricTile
              label="Max. speed (km/h)"
              value={formatSpeedValue(
                statistics.maximumSpeedKmh,
              )}
            />
          </View>

          <View style={styles.divider} />

          <DetailRow
            label="Average travel speed"
            value={formatSpeed(
              averageTravelSpeed,
            )}
          />

          <DetailRow
            label="Start time"
            value={formatTime(
              trip.startedAt,
              true,
            )}
          />

          <DetailRow
            label="End time"
            value={formatTime(
              trip.endedAt,
              true,
            )}
          />
        </View>

        {/* Recorded route */}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Recorded route
          </Text>

          <TripRoute samples={samples} />
        </View>

        {/* Road speed limits */}

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleInline}>
              Road speed limits
            </Text>

            <View
              style={[
                styles.lookupBadge,
                lookupStatus === 'completed' &&
                  styles.lookupBadgeComplete,
              ]}
            >
              <Text
                style={[
                  styles.lookupBadgeText,
                  lookupStatus === 'completed' &&
                    styles.lookupBadgeTextComplete,
                ]}
              >
                {lookupStatus === 'idle'
                  ? 'Not started'
                  : lookupStatus === 'loading'
                    ? 'Analyzing'
                    : lookupStatus === 'completed'
                      ? 'Completed'
                      : 'Failed'}
              </Text>
            </View>
          </View>

          <View style={styles.coverageHeader}>
            <Text style={styles.detailLabel}>
              Coverage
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

          <View style={styles.coverageStatistics}>
            <View style={styles.coverageStat}>
              <Text style={styles.coverageStatValue}>
                {matchedSamples}
              </Text>

              <Text style={styles.metricLabel}>
                Matched readings
              </Text>
            </View>

            <View style={styles.coverageDivider} />

            <View style={styles.coverageStat}>
              <Text style={styles.coverageStatValue}>
                {unmatchedSamples}
              </Text>

              <Text style={styles.metricLabel}>
                Unmatched readings
              </Text>
            </View>
          </View>

          <Text style={styles.disclaimer}>
            Running analysis sends the test route
            coordinates to Valhalla using
            OpenStreetMap data.
          </Text>

          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              lookupLoading &&
                styles.disabledButton,
              pressed &&
                styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{
              disabled: lookupLoading,
              busy: lookupLoading,
            }}
            testID="analyze-speed-limits"
            disabled={lookupLoading}
            onPress={
              analyzeRoadSpeedLimits
            }
          >
            {lookupLoading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator
                  size="small"
                  color={COLORS.white}
                />

                <Text style={styles.primaryButtonText}>
                  Analyzing road limits...
                </Text>
              </View>
            ) : (
              <Text style={styles.primaryButtonText}>
                {lookupStatus === 'idle'
                  ? 'Analyze Road Speed Limits'
                  : 'Run Speed Limit Analysis Again'}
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
            Road limits are estimates. GPS accuracy
            was not provided, and current limits
            may differ from those on the recording
            date.
          </Text>
        </View>

        {/* Driving events */}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Driving events
          </Text>

          <View style={styles.eventRow}>
            <EventTile
              label="Speeding readings"
              value={
                matchedSamples > 0
                  ? speedingCount
                  : '—'
              }
              status={
                !speedingComplete
                  ? matchedSamples > 0
                    ? 'Partial'
                    : 'Unknown'
                  : undefined
              }
              testID="simulation-speeding-count"
            />

            <EventTile
              label="Harsh braking"
              value={
                accelerationComplete
                  ? brakingCount
                  : '—'
              }
              testID="simulation-braking-count"
            />

            <EventTile
              label="Rapid acceleration"
              value={
                accelerationComplete
                  ? accelerationCount
                  : '—'
              }
              testID="simulation-acceleration-count"
            />
          </View>

          {!speedingComplete && (
            <Text style={styles.warningText}>
              {matchedSamples > 0
                ? 'Speeding analysis has partial coverage.'
                : 'Speeding analysis requires road speed limits.'}
            </Text>
          )}

          {matchedSamples > 0 && (
            <>
              <View style={styles.divider} />

              <DetailRow
                label="Speeding episodes"
                value={String(
                  speedingEpisodeCount,
                )}
              />

              <DetailRow
                label="Longest episode"
                value={
                  speedingEpisodeCount > 0
                    ? formatDuration(
                        longestSpeedingEpisodeSeconds *
                          1000,
                      )
                    : '—'
                }
              />

              <DetailRow
                label="Maximum over road limit"
                value={
                  maximumSpeedingExcessKmh !==
                  null
                    ? `+${maximumSpeedingExcessKmh.toFixed(
                        1,
                      )} km/h`
                    : '—'
                }
              />

              <DetailRow
                label="Observed speeding duration"
                value={formatDuration(
                  totalObservedSpeedingDurationSeconds *
                    1000,
                )}
              />

              <Text style={styles.disclaimer}>
                Episodes group consecutive speeding
                readings. Duration excludes gaps
                between episodes. Scoring still
                uses individual readings.
              </Text>
            </>
          )}

          {/* Expandable speeding episodes */}

          {speedingEpisodes.length > 0 && (
            <>
              <Pressable
                style={styles.expandButton}
                accessibilityRole="button"
                accessibilityState={{
                  expanded: showEpisodes,
                }}
                testID="toggle-speeding-episodes"
                onPress={() =>
                  setShowEpisodes(
                    current => !current,
                  )
                }
              >
                <Text style={styles.expandButtonText}>
                  {showEpisodes
                    ? 'Hide speeding episodes'
                    : `View speeding episodes (${speedingEpisodeCount})`}
                </Text>

                <View
                  style={[
                    styles.downChevron,
                    showEpisodes &&
                      styles.upChevron,
                  ]}
                />
              </Pressable>

              {showEpisodes && (
                <View>
                  {speedingEpisodes.map(
                    (episode, index) => (
                      <View
                        key={`${episode.startSequenceNo}-${episode.endSequenceNo}`}
                        style={styles.episodeCard}
                      >
                        <View style={styles.episodeHeader}>
                          <Text style={styles.episodeTitle}>
                            Episode {index + 1}
                          </Text>

                          <View style={styles.episodeBadge}>
                            <Text style={styles.episodeBadgeText}>
                              +{episode.maximumExcessKmh.toFixed(
                                1,
                              )}{' '}
                              km/h
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.episodeTime}>
                          {formatTime(
                            episode.startedAt,
                            true,
                          )}
                          {' – '}
                          {formatTime(
                            episode.endedAt,
                            true,
                          )}
                        </Text>

                        <View style={styles.episodeDivider} />

                        <DetailRow
                          label="Peak speed"
                          value={`${episode.maximumSpeedKmh.toFixed(
                            1,
                          )} km/h`}
                        />

                        <DetailRow
                          label="Estimated road limit"
                          value={
                            episode.minimumSpeedLimitKmh ===
                            episode.maximumSpeedLimitKmh
                              ? `${episode.minimumSpeedLimitKmh} km/h`
                              : `${episode.minimumSpeedLimitKmh}–${episode.maximumSpeedLimitKmh} km/h`
                          }
                        />

                        <DetailRow
                          label="Observed duration"
                          value={formatDuration(
                            episode.durationSeconds *
                              1000,
                          )}
                        />

                        <DetailRow
                          label="Speeding readings"
                          value={String(
                            episode.measurementCount,
                          )}
                        />
                      </View>
                    ),
                  )}
                </View>
              )}
            </>
          )}

          {/* Expandable raw measurements */}

          {events.length > 0 && (
            <>
              <Pressable
                style={styles.expandButton}
                accessibilityRole="button"
                accessibilityState={{
                  expanded: showMeasurements,
                }}
                testID="toggle-event-measurements"
                onPress={() =>
                  setShowMeasurements(
                    current => !current,
                  )
                }
              >
                <Text style={styles.expandButtonText}>
                  {showMeasurements
                    ? 'Hide event measurements'
                    : `View event measurements (${events.length})`}
                </Text>

                <View
                  style={[
                    styles.downChevron,
                    showMeasurements &&
                      styles.upChevron,
                  ]}
                />
              </Pressable>

              {showMeasurements && (
                <View>
                  {events.slice(0, 10).map(
                    (event, index) => (
                      <View
                        key={`${event.sequenceNo}-${event.eventType}-${index}`}
                        style={styles.episodeCard}
                      >
                        <Text style={styles.episodeTitle}>
                          {event.eventType ===
                          'speeding'
                            ? 'Speeding'
                            : event.eventType ===
                                'harsh_braking'
                              ? 'Harsh braking'
                              : 'Rapid acceleration'}
                        </Text>

                        <Text style={styles.episodeTime}>
                          {formatTime(
                            event.timestamp,
                            true,
                          )}
                        </Text>

                        <View style={styles.episodeDivider} />

                        <DetailRow
                          label="Measured value"
                          value={`${event.measuredValue.toFixed(
                            2,
                          )} ${event.unit}`}
                        />

                        <DetailRow
                          label="Detection threshold"
                          value={`${event.threshold} ${event.unit}`}
                        />

                        {event.speedLimitKmh !==
                          null && (
                          <DetailRow
                            label="Estimated road limit"
                            value={`${event.speedLimitKmh} km/h`}
                          />
                        )}
                      </View>
                    ),
                  )}

                  {events.length > 10 && (
                    <Text style={styles.disclaimer}>
                      Showing the first 10 of{' '}
                      {events.length} event
                      measurements.
                    </Text>
                  )}
                </View>
              )}
            </>
          )}

          {events.length === 0 && (
            <Text style={styles.disclaimer}>
              No events detected within the
              available measurements.
            </Text>
          )}
        </View>

        {/* GPS data quality */}

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitleInline}>
              GPS data quality
            </Text>

            <View style={styles.processedBadge}>
              <Text style={styles.processedBadgeText}>
                Processed
              </Text>
            </View>
          </View>

          <DetailRow
            label="Original readings"
            value={String(
              trip.originalRows,
            )}
          />

          <DetailRow
            label="Unique readings"
            value={String(
              samples.length,
            )}
          />

          <DetailRow
            label="Duplicate timestamps"
            value={String(
              trip.duplicateTimestamps,
            )}
          />

          <DetailRow
            label="GPS accuracy"
            value="Not provided"
          />

          <DetailRow
            label="Acceleration analysis"
            value={
              accelerationComplete
                ? 'Complete'
                : 'Insufficient data'
            }
          />

          <Text style={styles.disclaimer}>
            Duplicate timestamps are consolidated
            before event analysis.
          </Text>
        </View>

        {/* Simulation limitations */}

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>
            Academic simulation
          </Text>

          <Text style={styles.footerText}>
            Professor-provided GPS test data.
            No live GPS recording or database
            writes. Results are not a certified
            insurance risk assessment. Provisional scores
            depend on estimated road limits. Missing
            limits do not count as safe driving.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 30,
  },

  header: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
  },

  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 10,
    gap: 8,
    marginBottom: 10,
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

  backButtonText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
  },

  eyebrow: {
    color: COLORS.orange,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 7,
  },

  title: {
    color: COLORS.navy,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
  },

  subtitle: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },

  scoreCard: {
    backgroundColor: COLORS.navy,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },

  scoreCardTitle: {
    color: COLORS.lightText,
    fontSize: 15,
    fontWeight: '600',
  },

  scoreOverview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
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
    fontSize: 33,
    fontWeight: '800',
    lineHeight: 40,
  },

  ringMaximum: {
    color: COLORS.lightText,
    fontSize: 13,
    marginTop: 2,
  },

  scoreDescription: {
    flex: 1,
  },

  scoreBadge: {
    backgroundColor: COLORS.darkBorder,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    marginBottom: 8,
  },

  scoreBadgeText: {
    color: COLORS.lightText,
    fontSize: 11,
    fontWeight: '700',
  },

  provisionalBadge: {
    backgroundColor: COLORS.warningBackground,
  },

  provisionalBadgeText: {
    color: COLORS.warningText,
  },

  completeBadge: {
    backgroundColor: '#244D42',
  },

  completeBadgeText: {
    color: COLORS.lightGreen,
  },

  scoreStatus: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },

  scoreMessage: {
    color: COLORS.lightText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },

  darkDivider: {
    height: 1,
    backgroundColor: COLORS.darkBorder,
    marginVertical: 10,
  },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 14,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },

  sectionTitleInline: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 18,
    fontWeight: '700',
  },

  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },

  metric: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: 11,
  },

  metricValue: {
    color: COLORS.navy,
    fontSize: 24,
    fontWeight: '800',
  },

  metricLabel: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },

  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 12,
  },

  detailLabel: {
    flex: 1,
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 19,
  },

  detailValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
  },

  darkLabel: {
    color: COLORS.lightText,
  },

  darkValue: {
    color: COLORS.white,
  },

  highlightedValue: {
    color: COLORS.lightOrange,
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 10,
  },

  coverageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
  },

  coverageValue: {
    color: COLORS.navy,
    fontSize: 25,
    fontWeight: '800',
  },

  progressTrack: {
    height: 8,
    borderRadius: 5,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
  },

  progressFill: {
    height: 8,
    borderRadius: 5,
    backgroundColor: COLORS.orange,
  },

  coverageStatistics: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 6,
  },

  coverageStat: {
    flex: 1,
    alignItems: 'center',
  },

  coverageStatValue: {
    color: COLORS.navy,
    fontSize: 23,
    fontWeight: '700',
  },

  coverageDivider: {
    width: 1,
    height: 35,
    backgroundColor: COLORS.border,
  },

  lookupBadge: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },

  lookupBadgeText: {
    color: COLORS.gray,
    fontSize: 10,
    fontWeight: '600',
  },

  lookupBadgeComplete: {
    backgroundColor: COLORS.greenLight,
  },

  lookupBadgeTextComplete: {
    color: COLORS.green,
  },

  primaryButton: {
    backgroundColor: COLORS.navy,
    minHeight: 46,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },

  primaryButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },

  disabledButton: {
    opacity: 0.6,
  },

  pressed: {
    opacity: 0.75,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  eventRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },

  eventItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 11,
    paddingHorizontal: 5,
    paddingVertical: 13,
  },

  eventNumber: {
    color: COLORS.navy,
    fontSize: 27,
    fontWeight: '800',
  },

  eventNumberDetected: {
    color: COLORS.orange,
  },

  eventLabel: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 6,
  },

  partialLabel: {
    color: COLORS.warningText,
    fontSize: 11,
    marginTop: 5,
  },

  warningText: {
    color: COLORS.warningText,
    fontSize: 12,
    lineHeight: 18,
  },

  expandButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 13,
    marginTop: 12,
    gap: 10,
  },

  expandButtonText: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
  },

  downChevron: {
    width: 8,
    height: 8,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: COLORS.navy,
    transform: [
      { rotate: '45deg' },
    ],
    marginRight: 3,
    marginTop: -4,
  },

  upChevron: {
    transform: [
      { rotate: '225deg' },
    ],
    marginTop: 4,
  },

  episodeCard: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 13,
    marginTop: 10,
  },

  episodeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  episodeTitle: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
  },

  episodeBadge: {
    backgroundColor: '#FFE8D9',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },

  episodeBadgeText: {
    color: '#B94B12',
    fontSize: 12,
    fontWeight: '700',
  },

  episodeTime: {
    color: COLORS.gray,
    fontSize: 13,
    marginTop: 5,
  },

  episodeDivider: {
    backgroundColor: COLORS.border,
    height: 1,
    marginVertical: 8,
  },

  processedBadge: {
    backgroundColor: COLORS.greenLight,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },

  processedBadgeText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '600',
  },

  disclaimer: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },

  footer: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },

  footerTitle: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 5,
  },

  footerText: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },

  errorTitle: {
    color: COLORS.red,
    fontSize: 19,
    fontWeight: '700',
  },

  errorText: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
});