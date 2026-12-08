/**
 * File Name: DriverDashboard.tsx
 * Project: Mobile Driver Analytics System
 * Description: Driver dashboard, trip history,
 * test trip simulation, and trip comparison.
 */

import React, { useState } from 'react';

import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  formatTripDuration,
  formatTripDistance,
  getTripSamples,
  type TripHistoryItem,
} from '../services/TripHistoryService';

import type {
  ComparedTrip,
} from '../services/TripComparisonService';

import {
  useTripScore,
} from '../hooks/useTripScore';

import {
  loadSavedTripScoreAnalysis,
} from '../services/SavedTripScoreAnalysisService';

import { supabase } from '../supabase';

import LogoutButton from '../components/LogoutButton';

import TripComparisonScreen from './TripComparisonScreen';
import TestTripSimulationScreen from './TestTripSimulationScreen';
import SharingSettingsScreen from './SharingSettingsScreen';

type DriverDashboardProps = {
  driverName?: string | null;
  onStartTrip?: () => void;
  isStartingTrip?: boolean;
  trips?: TripHistoryItem[];
  isLoadingTrips?: boolean;
  tripHistoryError?: string | null;
  onSelectTrip?: (trip: TripHistoryItem) => void;
  onRetryTrips?: () => void;
};

type DashboardPage =
  | 'home'
  | 'history'
  | 'compare'
  | 'sharing'
  | 'simulation';

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  background: '#F5F7FA',
  gray: '#667085',
  border: '#E4E7EC',
  green: '#408565',
  greenLight: '#E9F5EE',
  red: '#B42318',
  scoreTrack: '#E4E7EC',
  lightText: '#D0D5DD',
};

function formatDate(value: string): string {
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

function formatFullDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleDateString(
    'en-GB',
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    },
  );
}

function formatDashboardDuration(
  startedAt: string,
  endedAt: string | null,
): string {
  if (endedAt === null) {
    return 'Unavailable';
  }

  const duration =
    new Date(endedAt).getTime() -
    new Date(startedAt).getTime();

  if (
    !Number.isFinite(duration) ||
    duration < 0
  ) {
    return 'Unavailable';
  }

  const seconds = Math.floor(duration / 1000);

  if (seconds < 60) {
    return `${seconds}s`;
  }

  if (seconds < 3600 && seconds % 60 !== 0) {
    const minutes = Math.floor(seconds / 60);

    return `${minutes}m ${seconds % 60}s`;
  }

  return formatTripDuration(
    startedAt,
    endedAt,
  );
}

function getScoreColor(score: number | null): string {
  if (score === null) {
    return COLORS.scoreTrack;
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

  const color = getScoreColor(
    normalizedScore,
  );

  return (
    <View
      style={styles.scoreRing}
      accessible
      accessibilityLabel={
        normalizedScore === null
          ? 'Driving score unavailable'
          : `Driving score ${normalizedScore} out of 100`
      }
      testID="dashboard-score-ring"
    >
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
                      ? color
                      : COLORS.scoreTrack,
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

      <View style={styles.scoreCenter}>
        <Text style={styles.scoreNumber}>
          {normalizedScore !== null
            ? Math.round(normalizedScore)
            : '—'}
        </Text>

        <Text style={styles.scoreDenominator}>
          / 100
        </Text>
      </View>
    </View>
  );
}

type LatestTripCardProps = {
  trip: TripHistoryItem;
  onSelectTrip?: (trip: TripHistoryItem) => void;
};

function LatestTripCard({
  trip,
  onSelectTrip,
}: LatestTripCardProps) {
  const { state, retry } = useTripScore(
    trip.id,
    loadSavedTripScoreAnalysis,
  );

  const score =
    state.status === 'loaded' &&
    state.result.status === 'scored'
      ? state.result.totalScore
      : null;

  const statusMessage =
    state.status === 'loading'
      ? 'Analyzing trip...'
      : state.status === 'error'
        ? 'Unable to load driving score.'
        : score === null
          ? 'Insufficient data for a driving score.'
          : 'Latest analyzed trip score.';

  return (
    <View
      style={styles.latestCard}
      testID="latest-trip-score-card"
    >
      <Text style={styles.latestEyebrow}>
        LATEST TRIP SCORE
      </Text>

      <View style={styles.latestTopRow}>
        <ScoreRing score={score} />

        <View style={styles.latestInfo}>
          <Text
            style={styles.latestScoreText}
            testID="dashboard-latest-score"
          >
            {score !== null
              ? `${score} / 100`
              : state.status === 'loading'
                ? 'Analyzing...'
                : 'Unavailable'}
          </Text>

          <Text style={styles.latestDate}>
            {formatFullDate(trip.startedAt)}
          </Text>

          <Text style={styles.latestMeta}>
            {new Date(
              trip.startedAt,
            ).toLocaleTimeString(
              'en-GB',
              {
                hour: '2-digit',
                minute: '2-digit',
              },
            )}
          </Text>

          <Text style={styles.latestMeta}>
            {formatTripDistance(
              trip.distanceKm,
            )}
            {' · '}
            {formatDashboardDuration(
              trip.startedAt,
              trip.endedAt,
            )}
          </Text>
        </View>
      </View>

      <Text style={styles.latestCaption}>
        {statusMessage}
      </Text>

      {state.status === 'error' && (
        <Pressable
          style={styles.scoreRetryButton}
          accessibilityRole="button"
          onPress={retry}
          testID="retry-latest-score"
        >
          <Text style={styles.scoreRetryText}>
            Retry score
          </Text>
        </Pressable>
      )}

      <Pressable
        style={[
          styles.breakdownButton,
          !onSelectTrip &&
            styles.disabledButton,
        ]}
        onPress={() => onSelectTrip?.(trip)}
        disabled={!onSelectTrip}
        accessibilityRole="button"
        testID="view-latest-trip-breakdown"
      >
        <Text style={styles.breakdownButtonText}>
          View trip breakdown
        </Text>
      </Pressable>
    </View>
  );
}

type TripCardProps = {
  trip: TripHistoryItem;
  onSelectTrip?: (trip: TripHistoryItem) => void;
  compact?: boolean;
};

function TripCard({
  trip,
  onSelectTrip,
  compact = false,
}: TripCardProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.tripCard,
        compact && styles.compactTripCard,
        pressed && styles.pressedButton,
      ]}
      onPress={() => onSelectTrip?.(trip)}
      disabled={!onSelectTrip}
      accessibilityRole="button"
      testID={`trip-${trip.id}`}
    >
      <View style={styles.tripCardHeader}>
        <Text style={styles.tripDate}>
          {formatDate(trip.startedAt)}
        </Text>

        <Text style={styles.chevron}>
          ›
        </Text>
      </View>

      <View style={compact && styles.compactTripMetaRow}>
        <Text style={[styles.tripMeta, compact && styles.compactTripMeta]}>
          {formatTripDistance(trip.distanceKm)}
          {'  ·  '}
          {formatDashboardDuration(trip.startedAt, trip.endedAt)}
        </Text>

        <View style={[styles.statusRow, compact && styles.compactStatusRow]}>
          <Text style={styles.statusLabel}>Save Status:</Text>
          <View style={styles.savedBadge}>
            <Text style={styles.savedText}>Saved</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

type NavIconType =
  | 'home'
  | 'history'
  | 'compare'
  | 'sharing';

function NavIcon({
  type,
  color,
}: {
  type: NavIconType;
  color: string;
}) {
  if (type === 'home') {
    return (
      <View style={styles.iconCanvas}>
        <View
          style={[
            styles.homeRoof,
            {
              borderTopColor: color,
              borderLeftColor: color,
            },
          ]}
        />

        <View
          style={[
            styles.homeBody,
            { borderColor: color },
          ]}
        />

        <View
          style={[
            styles.homeDoor,
            {
              borderColor: color,
              backgroundColor: COLORS.white,
            },
          ]}
        />
      </View>
    );
  }

  if (type === 'history') {
    return (
      <View style={styles.iconCanvas}>
        <View
          style={[
            styles.historyCircle,
            { borderColor: color },
          ]}
        />

        <View
          style={[
            styles.clockVertical,
            { backgroundColor: color },
          ]}
        />

        <View
          style={[
            styles.clockHorizontal,
            { backgroundColor: color },
          ]}
        />
      </View>
    );
  }

  if (type === 'compare') {
    return (
      <View style={styles.compareIcon}>
        {[9, 15, 21].map(
          (height, index) => (
            <View
              key={index}
              style={[
                styles.compareBar,
                {
                  height,
                  borderColor: color,
                },
              ]}
            />
          ),
        )}
      </View>
    );
  }

  return (
    <View style={styles.iconCanvas}>
      <View
        style={[
          styles.shieldOutline,
          { borderColor: color },
        ]}
      />

      <View
        style={[
          styles.shieldCheck,
          {
            borderBottomColor: color,
            borderLeftColor: color,
          },
        ]}
      />
    </View>
  );
}

type NavigationItemProps = {
  label: string;
  icon: NavIconType;
  active?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  testID: string;
};

function NavigationItem({
  label,
  icon,
  active = false,
  disabled = false,
  onPress,
  testID,
}: NavigationItemProps) {
  const color = active
    ? COLORS.orange
    : COLORS.gray;

  return (
    <Pressable
      style={[
        styles.navItem,
        disabled && styles.disabledButton,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        selected: active,
        disabled,
      }}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
    >
      <NavIcon
        type={icon}
        color={color}
      />

      <Text
        style={[
          styles.navLabel,
          active && styles.activeNavLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function DriverDashboard({
  driverName,
  onStartTrip,
  isStartingTrip = false,
  trips = [],
  isLoadingTrips = false,
  tripHistoryError = null,
  onSelectTrip,
  onRetryTrips,
}: DriverDashboardProps) {
  const [page, setPage] =
    useState<DashboardPage>('home');

  const sortedTrips = [...trips].sort(
    (first, second) =>
      new Date(second.startedAt).getTime() -
      new Date(first.startedAt).getTime(),
  );

  const latestTrip = sortedTrips[0];

  const visibleTrips =
    page === 'history'
      ? sortedTrips
      : sortedTrips.slice(0, 2);

  const displayName =
    typeof driverName === 'string' &&
    driverName.trim().length > 0
      ? driverName.trim().toUpperCase()
      : 'MOBILE DRIVER ANALYTICS';

  const loadTripForComparison = async (
    tripId: string,
  ): Promise<ComparedTrip> => {
    const trip = trips.find(
      item => item.id === tripId,
    );

    if (!trip) {
      throw new Error('Trip not found.');
    }

    const samples =
      await getTripSamples(tripId);

    return {
      trip,
      samples,
    };
  };

  const bottomNavigation = (
    <View
      style={styles.bottomNav}
      testID="driver-bottom-navigation"
    >
      <NavigationItem
        label="Home"
        icon="home"
        active={page === 'home'}
        onPress={() => setPage('home')}
        testID="dashboard-nav-home"
      />

      <NavigationItem
        label="History"
        icon="history"
        active={page === 'history'}
        onPress={() => setPage('history')}
        testID="dashboard-nav-history"
      />

      <NavigationItem
        label="Compare"
        icon="compare"
        active={page === 'compare'}
        onPress={() => setPage('compare')}
        testID="open-trip-comparison-button"
      />

      <NavigationItem
        label="Sharing"
        icon="sharing"
        active={page === 'sharing'}
        onPress={() => setPage('sharing')}
        testID="sharing-settings-button"
      />
    </View>
  );

  if (page === 'simulation') {
    return (
      <TestTripSimulationScreen
        onBack={() => setPage('home')}
      />
    );
  }

  if (page === 'sharing') {
    return (
      <View style={styles.screen}>
        <SharingSettingsScreen />
        {bottomNavigation}
      </View>
    );
  }

  if (page === 'compare') {
    return (
      <View style={styles.screen}>
        <TripComparisonScreen
          trips={trips}
          isLoadingTrips={isLoadingTrips}
          tripsError={tripHistoryError}
          onRetryTrips={onRetryTrips}
          loadTrip={loadTripForComparison}
          onBack={() => setPage('home')}
          onSelectTrip={onSelectTrip}
        />

        {bottomNavigation}
      </View>
    );
  }

  return (
    <View
      style={styles.screen}
      testID="driver-dashboard"
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}

        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={styles.eyebrow}>
              {page === 'history'
                ? 'YOUR JOURNEYS / HISTORY'
                : `DRIVER / ${displayName}`}
            </Text>

            {page === 'home' && (
              <LogoutButton supabase={supabase} compact />
            )}
          </View>

          <Text style={styles.title}>
            {page === 'history'
              ? 'Trip history.'
              : 'Ready when you are.'}
          </Text>

          {page === 'history' && (
            <Text style={styles.headerSubtitle}>
              Review your recorded journeys.
            </Text>
          )}
        </View>

        <View style={styles.content}>
          {page === 'home' && (
            <>
              {/* Start trip */}

              <Pressable
                style={[
                  styles.startTripButton,
                  (!onStartTrip ||
                    isStartingTrip) &&
                    styles.disabledButton,
                ]}
                onPress={onStartTrip}
                disabled={
                  !onStartTrip || isStartingTrip
                }
                accessibilityRole="button"
                accessibilityLabel="Start Trip"
                testID="start-trip-button"
              >
                <Text style={styles.startTripText}>
                  {isStartingTrip
                    ? 'Starting Trip...'
                    : '+  Start Trip'}
                </Text>
              </Pressable>

              {/* Latest trip score */}

              {!isLoadingTrips &&
                !tripHistoryError &&
                latestTrip && (
                  <LatestTripCard
                    key={latestTrip.id}
                    trip={latestTrip}
                    onSelectTrip={onSelectTrip}
                  />
                )}

              {!isLoadingTrips &&
                !tripHistoryError &&
                !latestTrip && (
                  <View style={styles.latestCard}>
                    <Text style={styles.latestEyebrow}>
                      LATEST TRIP SCORE
                    </Text>

                    <View style={styles.latestTopRow}>
                      <ScoreRing score={null} />

                      <View style={styles.latestInfo}>
                        <Text style={styles.latestScoreText}>
                          No trips yet
                        </Text>

                        <Text style={styles.latestMeta}>
                          Your driving score will
                          appear here after your
                          first analyzed trip.
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
            </>
          )}

          {/* Trip history */}

          <View testID="trip-history-section">
            <View style={styles.historyHeading}>
              <Text style={styles.sectionTitle}>
                {page === 'history' ? 'All trips' : 'Recent trips'}
              </Text>

              {page === 'home' && (
                <Pressable
                  onPress={() => setPage('history')}
                  accessibilityRole="button"
                  accessibilityLabel="View all trip history"
                  testID="view-all-trip-history"
                  style={styles.viewAllButton}
                >
                  <Text style={styles.viewAllText}>View all ›</Text>
                </Pressable>
              )}
            </View>

            {isLoadingTrips ? (
              <View style={styles.messageCard}>
                <Text
                  style={styles.emptyText}
                  testID="trip-history-loading"
                >
                  Loading trips...
                </Text>
              </View>
            ) : tripHistoryError ? (
              <View style={styles.messageCard}>
                <Text
                  style={styles.errorText}
                  testID="trip-history-error"
                >
                  {tripHistoryError}
                </Text>

                {onRetryTrips && (
                  <Pressable
                    style={styles.retryButton}
                    onPress={onRetryTrips}
                    accessibilityRole="button"
                    testID="retry-trip-history"
                  >
                    <Text style={styles.retryText}>
                      Retry
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : visibleTrips.length === 0 ? (
              <View style={styles.messageCard}>
                <Text
                  style={styles.emptyText}
                  testID="trip-history-empty"
                >
                  No trips recorded
                </Text>
              </View>
            ) : (
              visibleTrips.map(trip => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  onSelectTrip={onSelectTrip}
                  compact={page === 'home'}
                />
              ))
            )}
          </View>

          {page === 'home' && (
            <Pressable
              style={({ pressed }) => [
                styles.simulationButton,
                pressed && styles.pressedButton,
              ]}
              onPress={() => setPage('simulation')}
              accessibilityRole="button"
              accessibilityLabel="Test Trip Simulation"
              testID="test-trip-simulation-button"
            >
              <View style={styles.simulationInfo}>
                <Text style={styles.simulationTitle}>
                  Test Trip Simulation
                </Text>
                <Text style={styles.simulationSubtitle}>
                  Analyze professor-provided GPS data
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      {bottomNavigation}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 12,
  },

  header: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
  },

  eyebrow: {
    flex: 1,
    color: COLORS.gray,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
  },

  title: {
    color: COLORS.navy,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
  },

  headerSubtitle: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  startTripButton: {
    backgroundColor: COLORS.orange,
    minHeight: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 14,
  },

  startTripText: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: '700',
  },

  disabledButton: {
    opacity: 0.5,
  },

  pressedButton: {
    opacity: 0.8,
  },

  latestCard: {
    backgroundColor: COLORS.navy,
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
  },

  latestEyebrow: {
    color: COLORS.lightText,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 12,
  },

  latestTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },

  scoreRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },

  ringSegment: {
    position: 'absolute',
    width: 4,
    height: 9,
    borderRadius: 2,
  },

  scoreCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  scoreNumber: {
    color: COLORS.navy,
    fontSize: 30,
    fontWeight: '800',
  },

  scoreDenominator: {
    color: COLORS.gray,
    fontSize: 11,
    marginTop: 2,
  },

  latestInfo: {
    flex: 1,
  },

  latestScoreText: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },

  latestDate: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 3,
  },

  latestMeta: {
    color: COLORS.lightText,
    fontSize: 12,
    lineHeight: 18,
  },

  latestCaption: {
    color: COLORS.lightText,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 12,
  },

  breakdownButton: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },

  breakdownButtonText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  scoreRetryButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    marginBottom: 8,
  },

  scoreRetryText: {
    color: COLORS.white,
    fontWeight: '600',
    fontSize: 13,
    textDecorationLine: 'underline',
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: '700',
  },

  tripCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },

  tripCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  tripDate: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },

  chevron: {
    color: COLORS.navy,
    fontSize: 22,
    fontWeight: '600',
    marginLeft: 12,
  },

  tripMeta: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },

  statusLabel: {
    color: COLORS.gray,
    fontSize: 11,
  },

  savedBadge: {
    backgroundColor: COLORS.greenLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },

  savedText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },

  messageCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },

  emptyText: {
    color: COLORS.gray,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
  },

  errorText: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 21,
  },

  retryButton: {
    backgroundColor: COLORS.orange,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginTop: 12,
  },

  retryText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  simulationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  simulationInfo: {
    flex: 1,
  },

  simulationSubtitle: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },

  simulationTitle: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
  },

  historyHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },

  viewAllButton: {
    paddingVertical: 8,
    paddingLeft: 12,
  },

  viewAllText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
  },

  compactTripCard: {
    padding: 10,
    marginBottom: 8,
  },

  compactTripMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },

  compactTripMeta: {
    marginTop: 0,
  },

  compactStatusRow: {
    marginTop: 0,
  },

  bottomNav: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 20,
  },

  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
  },

  navLabel: {
    color: COLORS.gray,
    fontSize: 11,
    fontWeight: '500',
  },

  activeNavLabel: {
    color: COLORS.navy,
    fontWeight: '700',
  },

  iconCanvas: {
    width: 24,
    height: 24,
    position: 'relative',
  },

  homeRoof: {
    position: 'absolute',
    left: 5,
    top: 3,
    width: 14,
    height: 14,
    borderTopWidth: 1.8,
    borderLeftWidth: 1.8,
    transform: [
      { rotate: '45deg' },
    ],
  },

  homeBody: {
    position: 'absolute',
    left: 4,
    top: 10,
    width: 16,
    height: 12,
    borderLeftWidth: 1.8,
    borderRightWidth: 1.8,
    borderBottomWidth: 1.8,
  },

  homeDoor: {
    position: 'absolute',
    left: 9,
    top: 14,
    width: 6,
    height: 8,
    borderWidth: 1.5,
    borderBottomWidth: 0,
  },

  historyCircle: {
    position: 'absolute',
    left: 2,
    top: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.8,
  },

  clockVertical: {
    position: 'absolute',
    left: 11,
    top: 6,
    width: 2,
    height: 7,
    borderRadius: 1,
  },

  clockHorizontal: {
    position: 'absolute',
    left: 12,
    top: 11,
    width: 5,
    height: 2,
    borderRadius: 1,
    transform: [
      { rotate: '35deg' },
    ],
  },

  compareIcon: {
    width: 24,
    height: 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
    paddingBottom: 2,
  },

  compareBar: {
    width: 5,
    borderWidth: 1.5,
    borderRadius: 1,
  },

  shieldOutline: {
    position: 'absolute',
    left: 3,
    top: 1,
    width: 18,
    height: 22,
    borderWidth: 1.8,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },

  shieldCheck: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 9,
    height: 5,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    transform: [
      { rotate: '-45deg' },
    ],
  },
});

export default DriverDashboard;