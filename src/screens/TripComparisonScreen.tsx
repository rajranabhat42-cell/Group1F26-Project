/**
 * File Name: TripComparisonScreen.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Side-by-side comparison of saved trips.
 * User Story: US10 / AB#55
 */

import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  compareTrips,
  type ComparedTrip,
  type ComparisonRow,
} from '../services/TripComparisonService';

import {
  formatTripDistance,
  type TripHistoryItem,
} from '../services/TripHistoryService';

import {
  loadSavedTripScoreAnalysis,
} from '../services/SavedTripScoreAnalysisService';

import {
  calculateTripScore,
  type TripEventAnalysis,
  type ScoreCategory,
} from '../services/TripScoreCalculator';

export const COMPARISON_LOAD_ERROR =
  'Could not load these trips for comparison.';

type AnalysisRow = {
  key: string;
  label: string;
  first: string;
  second: string;
};

type ComparisonState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      rows: ComparisonRow[];
      analysisRows: AnalysisRow[];
      scoreLoadFailed: boolean;
    };

type TripComparisonScreenProps = {
  trips: TripHistoryItem[];
  isLoadingTrips?: boolean;
  tripsError?: string | null;
  onRetryTrips?: () => void;
  loadTrip: (tripId: string) => Promise<ComparedTrip>;
  onBack: () => void;
  onSelectTrip?: (trip: TripHistoryItem) => void;
};

type TripSlot = 0 | 1;

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  background: '#F5F7FA',
  gray: '#667085',
  border: '#E4E7EC',
  red: '#B42318',
  warning: '#92651C',
  warningLight: '#FFF4D6',
};

const ANALYSIS_METRICS: {
  key: ScoreCategory;
  label: string;
}[] = [
  {
    key: 'speeding',
    label: 'Speeding readings',
  },
  {
    key: 'harshBraking',
    label: 'Harsh braking',
  },
  {
    key: 'rapidAcceleration',
    label: 'Rapid accel.',
  },
];

const METRIC_LABELS: Record<string, string> = {
  distance: 'Distance',
  duration: 'Duration',
  averageSpeed: 'Avg. speed',
  maximumSpeed: 'Max. speed',
  gpsSamples: 'GPS samples',
};

function formatTripLabel(
  trip: TripHistoryItem,
): string {
  const date = new Date(trip.startedAt);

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

  return `${day}, ${time}`;
}

function formatDuration(
  trip: TripHistoryItem,
): string {
  const seconds =
    typeof trip.durationSeconds === 'number' &&
    Number.isFinite(trip.durationSeconds) &&
    trip.durationSeconds >= 0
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
  const remaining = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m${
      remaining > 0 ? ` ${remaining}s` : ''
    }`;
  }

  return `${minutes}m${
    remaining > 0 ? ` ${remaining}s` : ''
  }`;
}

function formatEventCount(
  analysis: TripEventAnalysis | null,
  category: ScoreCategory,
): string {
  const result = analysis?.[category];

  return result?.status === 'completed' ||
    result?.status === 'partial'
    ? String(result.eventCount)
    : 'Unavailable';
}

function formatScore(
  analysis: TripEventAnalysis | null,
): string {
  const result = calculateTripScore(analysis);

  return result.status === 'scored'
    ? `${result.totalScore}/100`
    : 'Unavailable';
}

function formatDisplayValue(
  value: string,
): string {
  return value === 'Unavailable'
    ? '—'
    : value;
}

async function loadAnalysisSafely(
  tripId: string,
): Promise<{
  analysis: TripEventAnalysis | null;
  failed: boolean;
}> {
  try {
    const analysis =
      await loadSavedTripScoreAnalysis(tripId);

    return {
      analysis,
      failed: false,
    };
  } catch {
    return {
      analysis: null,
      failed: true,
    };
  }
}

function buildAnalysisRows(
  first: TripEventAnalysis | null,
  second: TripEventAnalysis | null,
): AnalysisRow[] {
  return [
    ...ANALYSIS_METRICS.map(metric => ({
      key: metric.key,
      label: metric.label,
      first: formatEventCount(
        first,
        metric.key,
      ),
      second: formatEventCount(
        second,
        metric.key,
      ),
    })),
    {
      key: 'score',
      label: 'Trip score',
      first: formatScore(first),
      second: formatScore(second),
    },
  ];
}

type MetricRowProps = {
  label: string;
  first: string;
  second: string;
  testID?: string;
  highlighted?: boolean;
};

function MetricRow({
  label,
  first,
  second,
  testID,
  highlighted = false,
}: MetricRowProps) {
  return (
    <View
      style={[
        styles.metricRow,
        highlighted && styles.scoreRow,
      ]}
      testID={testID}
    >
      <Text
        style={[
          styles.metricLabel,
          highlighted && styles.highlightedLabel,
        ]}
      >
        {label}
      </Text>

      <Text
        accessibilityLabel={first}
        style={[
          styles.metricValue,
          highlighted && styles.highlightedValue,
          first === 'Unavailable' &&
            styles.unavailableValue,
        ]}
      >
        {formatDisplayValue(first)}
      </Text>

      <Text
        accessibilityLabel={second}
        style={[
          styles.metricValue,
          highlighted && styles.highlightedValue,
          second === 'Unavailable' &&
            styles.unavailableValue,
        ]}
      >
        {formatDisplayValue(second)}
      </Text>
    </View>
  );
}

function TripComparisonScreen({
  trips,
  isLoadingTrips = false,
  tripsError = null,
  onRetryTrips,
  loadTrip,
}: TripComparisonScreenProps) {
  const [selectedIds, setSelectedIds] =
    useState<[string | null, string | null]>([
      null,
      null,
    ]);

  const [activePicker, setActivePicker] =
    useState<TripSlot | null>(null);

  const [comparison, setComparison] =
    useState<ComparisonState>({
      status: 'idle',
    });

  const requestRef = useRef(0);

  useEffect(() => {
    return () => {
      requestRef.current += 1;
    };
  }, []);

  const sortedTrips = [...trips].sort(
    (first, second) =>
      new Date(second.startedAt).getTime() -
      new Date(first.startedAt).getTime(),
  );

  const firstTrip = trips.find(
    trip => trip.id === selectedIds[0],
  );

  const secondTrip = trips.find(
    trip => trip.id === selectedIds[1],
  );

  const selectedCount =
    Number(Boolean(firstTrip)) +
    Number(Boolean(secondTrip));

  const canCompare =
    Boolean(firstTrip) &&
    Boolean(secondTrip) &&
    firstTrip?.id !== secondTrip?.id &&
    !isLoadingTrips &&
    !tripsError &&
    comparison.status !== 'loading';

  function selectTrip(
    slot: TripSlot,
    tripId: string,
  ) {
    const otherSlot = slot === 0 ? 1 : 0;

    if (selectedIds[otherSlot] === tripId) {
      return;
    }

    requestRef.current += 1;

    setComparison({
      status: 'idle',
    });

    setSelectedIds(current => {
      const next: [
        string | null,
        string | null,
      ] = [...current];

      next[slot] = tripId;

      return next;
    });

    setActivePicker(null);
  }

  function clearTrip(slot: TripSlot) {
    requestRef.current += 1;

    setComparison({
      status: 'idle',
    });

    setSelectedIds(current => {
      const next: [
        string | null,
        string | null,
      ] = [...current];

      next[slot] = null;

      return next;
    });

    setActivePicker(null);
  }

  async function runComparison() {
    if (
      !canCompare ||
      !firstTrip ||
      !secondTrip
    ) {
      return;
    }

    const request = ++requestRef.current;

    setComparison({
      status: 'loading',
    });

    try {
      // Load authenticated saved trips.
      const [first, second] =
        await Promise.all([
          loadTrip(firstTrip.id),
          loadTrip(secondTrip.id),
        ]);

      if (request !== requestRef.current) {
        return;
      }

      const rows = compareTrips(
        first,
        second,
      ).map(row =>
        row.key === 'duration'
          ? {
              ...row,
              first: formatDuration(first.trip),
              second: formatDuration(second.trip),
            }
          : row,
      );

      // Load individual driving analysis.
      const [firstResult, secondResult] =
        await Promise.all([
          loadAnalysisSafely(first.trip.id),
          loadAnalysisSafely(second.trip.id),
        ]);

      if (request !== requestRef.current) {
        return;
      }

      setComparison({
        status: 'ready',
        rows,
        analysisRows: buildAnalysisRows(
          firstResult.analysis,
          secondResult.analysis,
        ),
        scoreLoadFailed:
          firstResult.failed ||
          secondResult.failed,
      });
    } catch {
      if (request === requestRef.current) {
        setComparison({
          status: 'error',
          message: COMPARISON_LOAD_ERROR,
        });
      }
    }
  }

  function renderSelector(
    slot: TripSlot,
    trip: TripHistoryItem | undefined,
  ) {
    const label = slot === 0
      ? 'Trip A'
      : 'Trip B';

    return (
      <Pressable
        style={({ pressed }) => [
          styles.selector,
          pressed && styles.pressed,
        ]}
        onPress={() =>
          setActivePicker(slot)
        }
        accessibilityRole="button"
        accessibilityLabel={`Select ${label}`}
        testID={`select-trip-${slot === 0 ? 'a' : 'b'}`}
      >
        <Text style={styles.selectorLabel}>
          {label}
        </Text>

        <Text
          style={[
            styles.selectorValue,
            !trip && styles.selectorPlaceholder,
          ]}
        >
          {trip
            ? formatTripLabel(trip)
            : 'Choose a trip'}
        </Text>

        <View style={styles.chevron} />
      </Pressable>
    );
  }

  return (
    <View
      style={styles.screen}
      testID="trip-comparison-screen"
    >
      <ScrollView
        contentContainerStyle={
          styles.scrollContent
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}

        <View style={styles.header}>
          <Text style={styles.eyebrow}>
            SIDE BY SIDE
          </Text>

          <Text style={styles.title}>
            Compare two trips
          </Text>

          <Text style={styles.subtitle}>
            Same measures. Separate trip scores.
          </Text>
        </View>

        <View style={styles.content}>
          {/* Compact trip selection */}

          <View style={styles.card}>
            {isLoadingTrips ? (
              <Text
                style={styles.placeholder}
                testID="comparison-trips-loading"
              >
                Loading trips...
              </Text>
            ) : tripsError ? (
              <>
                <Text
                  style={styles.errorText}
                  testID="comparison-trips-error"
                >
                  {tripsError}
                </Text>

                {onRetryTrips && (
                  <Pressable
                    style={styles.compareButton}
                    onPress={onRetryTrips}
                    accessibilityRole="button"
                    testID="retry-comparison-trips"
                  >
                    <Text style={styles.buttonText}>
                      Retry
                    </Text>
                  </Pressable>
                )}
              </>
            ) : trips.length < 2 ? (
              <Text
                style={styles.placeholder}
                testID="comparison-empty"
              >
                You need at least two saved trips
                to compare.
              </Text>
            ) : (
              <>
                {renderSelector(0, firstTrip)}
                {renderSelector(1, secondTrip)}

                <Pressable
                  style={({ pressed }) => [
                    styles.compareButton,
                    !canCompare && styles.disabled,
                    pressed && styles.pressed,
                  ]}
                  disabled={!canCompare}
                  onPress={runComparison}
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: !canCompare,
                    busy:
                      comparison.status ===
                      'loading',
                  }}
                  testID="compare-selected-trips"
                >
                  {comparison.status ===
                  'loading' ? (
                    <ActivityIndicator
                      color={COLORS.navy}
                    />
                  ) : (
                    <Text style={styles.buttonText}>
                      {selectedCount === 2
                        ? 'Compare Trips'
                        : `Select ${2 - selectedCount} more`}
                    </Text>
                  )}
                </Pressable>
              </>
            )}
          </View>

          {/* Loading state */}

          {comparison.status === 'loading' && (
            <View style={styles.card}>
              <Text
                style={styles.placeholder}
                testID="comparison-loading"
              >
                Loading comparison...
              </Text>
            </View>
          )}

          {/* Error state */}

          {comparison.status === 'error' && (
            <View style={styles.card}>
              <Text
                style={styles.errorText}
                testID="comparison-error"
              >
                {comparison.message}
              </Text>

              <Pressable
                style={styles.compareButton}
                onPress={runComparison}
                accessibilityRole="button"
                testID="retry-comparison"
              >
                <Text style={styles.buttonText}>
                  Retry
                </Text>
              </Pressable>
            </View>
          )}

          {/* Side-by-side comparison */}

          {comparison.status === 'ready' && (
            <>
              <View
                style={styles.card}
                testID="comparison-results"
              >
                <View style={styles.tableHeader}>
                  <Text style={styles.metricLabel}>
                    Metric
                  </Text>

                  <Text style={styles.tableHeading}>
                    Trip A
                  </Text>

                  <Text style={styles.tableHeading}>
                    Trip B
                  </Text>
                </View>

                {comparison.rows.map(row => (
                  <MetricRow
                    key={row.key}
                    label={
                      METRIC_LABELS[row.key] ??
                      row.label
                    }
                    first={row.first}
                    second={row.second}
                    testID={`comparison-row-${row.key}`}
                  />
                ))}

                <View style={styles.divider} />

                {comparison.analysisRows.map(
                  row => (
                    <MetricRow
                      key={row.key}
                      label={row.label}
                      first={row.first}
                      second={row.second}
                      highlighted={
                        row.key === 'score'
                      }
                      testID={`comparison-row-${row.key}`}
                    />
                  ),
                )}

                {[
                  ...comparison.rows,
                  ...comparison.analysisRows,
                ].some(
                  row =>
                    row.first === 'Unavailable' ||
                    row.second === 'Unavailable',
                ) && (
                  <Text style={styles.legend}>
                    — Insufficient or unavailable data
                  </Text>
                )}
              </View>

              {comparison.scoreLoadFailed && (
                <View style={styles.warning}>
                  <Text style={styles.warningText}>
                    Some driving analysis results
                    could not be loaded. Run the
                    comparison again to retry.
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* Trip selection modal */}

      <Modal
        visible={activePicker !== null}
        transparent
        animationType="slide"
        onRequestClose={() =>
          setActivePicker(null)
        }
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() =>
              setActivePicker(null)
            }
            accessibilityRole="button"
            accessibilityLabel="Close trip selector"
          />

          <View style={styles.modalPanel}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activePicker === 0
                  ? 'Select Trip A'
                  : 'Select Trip B'}
              </Text>

              <Pressable
                onPress={() =>
                  setActivePicker(null)
                }
                style={styles.closeButton}
                accessibilityRole="button"
                testID="close-trip-picker"
              >
                <Text style={styles.closeText}>
                  Close
                </Text>
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Recorded trips · Newest first
            </Text>

            <ScrollView
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
            >
              {activePicker !== null &&
                sortedTrips.map(trip => {
                  const slot = activePicker;
                  const otherSlot =
                    slot === 0 ? 1 : 0;

                  const selected =
                    selectedIds[slot] === trip.id;

                  const unavailable =
                    selectedIds[otherSlot] ===
                    trip.id;

                  return (
                    <Pressable
                      key={trip.id}
                      style={[
                        styles.tripOption,
                        selected &&
                          styles.selectedOption,
                        unavailable &&
                          styles.disabled,
                      ]}
                      disabled={unavailable}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected,
                        disabled: unavailable,
                      }}
                      onPress={() => {
                        if (unavailable) {
                          return;
                        }

                        selectTrip(slot, trip.id);
                      }}
                      testID={`compare-trip-${trip.id}`}
                    >
                      <View style={styles.tripOptionRow}>
                        <View style={styles.tripOptionContent}>
                          <Text style={styles.tripDate}>
                            {formatTripLabel(trip)}
                          </Text>

                          <Text style={styles.tripInfo}>
                            {formatDisplayValue(
                              formatTripDistance(
                                trip.distanceKm,
                              ),
                            )}
                            {' · '}
                            {formatDisplayValue(
                              formatDuration(trip),
                            )}
                          </Text>

                          {unavailable && (
                            <Text style={styles.selectedText}>
                              Selected for the
                              other trip
                            </Text>
                          )}

                          {selected && (
                            <Text style={styles.selectedText}>
                              Currently selected
                            </Text>
                          )}
                        </View>

                        <View
                          style={[
                            styles.radio,
                            selected &&
                              styles.radioSelected,
                          ]}
                        >
                          {selected && (
                            <View style={styles.radioDot} />
                          )}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
            </ScrollView>

            {activePicker !== null &&
              selectedIds[activePicker] !==
                null && (
                <Pressable
                  style={styles.clearButton}
                  accessibilityRole="button"
                  testID="clear-trip-selection"
                  onPress={() => {
                    if (activePicker !== null) {
                      clearTrip(activePicker);
                    }
                  }}
                >
                  <Text style={styles.clearText}>
                    Clear selection
                  </Text>
                </Pressable>
              )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    paddingBottom: 12,
  },

  header: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
  },

  eyebrow: {
    color: COLORS.gray,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 6,
  },

  title: {
    color: COLORS.navy,
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.8,
  },

  subtitle: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 19,
    marginTop: 5,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },

  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
    gap: 8,
  },

  selectorLabel: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  selectorValue: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
  },

  selectorPlaceholder: {
    color: COLORS.gray,
    fontWeight: '400',
  },

  chevron: {
    width: 8,
    height: 8,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: COLORS.navy,
    transform: [
      { rotate: '45deg' },
    ],
    marginLeft: 4,
    marginRight: 2,
    marginTop: -4,
  },

  compareButton: {
    backgroundColor: COLORS.orange,
    borderRadius: 11,
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },

  buttonText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },

  disabled: {
    opacity: 0.45,
  },

  pressed: {
    opacity: 0.8,
  },

  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 9,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  tableHeading: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },

  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 6,
  },

  metricLabel: {
    flex: 1.4,
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 19,
  },

  metricValue: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    textAlign: 'right',
  },

  unavailableValue: {
    color: COLORS.gray,
    fontWeight: '400',
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 3,
  },

  scoreRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 3,
    paddingTop: 10,
    paddingBottom: 8,
  },

  highlightedLabel: {
    color: COLORS.navy,
    fontWeight: '700',
  },

  highlightedValue: {
    fontWeight: '700',
  },

  legend: {
    color: COLORS.gray,
    fontSize: 11,
    lineHeight: 15,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    marginTop: 3,
  },

  placeholder: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingVertical: 12,
  },

  errorText: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },

  warning: {
    backgroundColor: COLORS.warningLight,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },

  warningText: {
    color: COLORS.warning,
    fontSize: 13,
    lineHeight: 18,
  },

  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(20,35,61,0.35)',
  },

  modalBackdrop: {
    flex: 1,
  },

  modalPanel: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: '75%',
  },

  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 16,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  modalTitle: {
    color: COLORS.navy,
    fontSize: 22,
    fontWeight: '800',
  },

  modalSubtitle: {
    color: COLORS.gray,
    fontSize: 13,
    marginTop: 6,
    marginBottom: 16,
  },

  closeButton: {
    paddingVertical: 10,
    paddingLeft: 12,
  },

  closeText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
  },

  modalList: {
    flexGrow: 0,
  },

  tripOption: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },

  selectedOption: {
    borderColor: COLORS.orange,
  },

  tripOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  tripOptionContent: {
    flex: 1,
  },

  tripDate: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
  },

  tripInfo: {
    color: COLORS.gray,
    fontSize: 14,
    marginTop: 6,
  },

  selectedText: {
    color: COLORS.warning,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },

  radio: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: COLORS.gray,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },

  radioSelected: {
    borderColor: COLORS.orange,
  },

  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.orange,
  },

  clearButton: {
    alignItems: 'center',
    paddingVertical: 14,
  },

  clearText: {
    color: COLORS.red,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default TripComparisonScreen;