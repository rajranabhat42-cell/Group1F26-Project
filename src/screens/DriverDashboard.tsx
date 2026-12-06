/**
 * File Name: DriverDashboard.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Displays the driver dashboard and trip history.
 * User Story: US03 / AB#17, US07 / AB#44
 */

import React from 'react';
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
  type TripHistoryItem,
} from '../services/TripHistoryService';

type DriverDashboardProps = {
  onStartTrip?: () => void;
  isStartingTrip?: boolean;
  trips?: TripHistoryItem[];
  isLoadingTrips?: boolean;
  tripHistoryError?: string | null;
  onSelectTrip?: (trip: TripHistoryItem) => void;
  onRetryTrips?: () => void;
  onSharingSettings?: () => void;
};

function DriverDashboard({
  onStartTrip,
  isStartingTrip = false,
  trips = [],
  isLoadingTrips = false,
  tripHistoryError = null,
  onSelectTrip,
  onRetryTrips,
  onSharingSettings,
}: DriverDashboardProps) {

  // Display newest trips first.
  const sortedTrips = [...trips].sort(
    (a, b) =>
      new Date(b.startedAt).getTime() -
      new Date(a.startedAt).getTime(),
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="driver-dashboard"
    >
      {/* Dashboard header */}
      <View style={styles.header}>
        <Text style={styles.title}>
          Driver Dashboard
        </Text>

        <Text style={styles.subtitle}>
          Mobile Driver Analytics
        </Text>
      </View>

      {/* Start Trip action */}
      <Pressable
        style={[
          styles.startTripButton,
          (!onStartTrip || isStartingTrip) &&
            styles.disabledButton,
        ]}
        onPress={onStartTrip}
        disabled={!onStartTrip || isStartingTrip}
        accessibilityRole="button"
        accessibilityLabel="Start Trip"
        testID="start-trip-button"
      >
        <Text style={styles.startTripButtonText}>
          {isStartingTrip
            ? 'Starting Trip...'
            : 'Start Trip'}
        </Text>
      </Pressable>

      {/* Sharing Settings navigation */}
      <Pressable
        style={styles.sharingButton}
        onPress={onSharingSettings}
        disabled={!onSharingSettings}
        accessibilityRole="button"
        accessibilityLabel="Sharing Settings"
        testID="sharing-settings-button"
      >
        <Text style={styles.sharingButtonText}>
          Sharing Settings
        </Text>
      </Pressable>

      {/* Trip History section */}
      <View
        style={styles.section}
        testID="trip-history-section"
      >
        <Text style={styles.sectionTitle}>
          Trip History
        </Text>

        {isLoadingTrips ? (
          <Text
            style={styles.emptyText}
            testID="trip-history-loading"
          >
            Loading trips...
          </Text>
        ) : tripHistoryError ? (
          <View>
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
        ) : sortedTrips.length === 0 ? (
          <View style={styles.sectionBody}>
            <Text
              style={styles.emptyText}
              testID="trip-history-empty"
            >
              No trips recorded
            </Text>
          </View>
        ) : (
          sortedTrips.map(trip => (
            <Pressable
              key={trip.id}
              style={styles.tripCard}
              onPress={() => onSelectTrip?.(trip)}
              disabled={!onSelectTrip}
              accessibilityRole="button"
              testID={`trip-${trip.id}`}
            >
              <Text style={styles.tripDate}>
                {new Date(
                  trip.startedAt,
                ).toLocaleString()}
              </Text>

              <Text style={styles.tripInfo}>
                Distance:{' '}
                {formatTripDistance(trip.distanceKm)}
              </Text>

              <Text style={styles.tripInfo}>
                Duration:{' '}
                {formatTripDuration(
                  trip.startedAt,
                  trip.endedAt,
                )}
              </Text>

              <View style={styles.statusRow}>
                <Text style={styles.tripInfo}>
                  Save Status:
                </Text>

                <Text style={styles.savedText}>
                  Saved
                </Text>
              </View>

              {onSelectTrip && (
                <Text style={styles.detailsText}>
                  View trip details
                </Text>
              )}
            </Pressable>
          ))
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
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#3E2C23',
  },
  subtitle: {
    marginTop: 4,
    fontSize: 15,
    color: '#7A6555',
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E3D9CC',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#3E2C23',
    marginBottom: 12,
  },
  sectionBody: {
    minHeight: 80,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#7A6555',
  },
  startTripButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  startTripButtonText: {
    color: '#14233D',
    fontSize: 16,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.5,
  },
  tripCard: {
    backgroundColor: '#F5F0E8',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E3D9CC',
  },
  tripDate: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3E2C23',
    marginBottom: 6,
  },
  tripInfo: {
    fontSize: 14,
    color: '#7A6555',
    marginTop: 4,
  },
  detailsText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#B94B12',
    marginTop: 12,
  },
  errorText: {
    fontSize: 14,
    color: '#B91C1C',
    marginVertical: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  savedText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#16A34A',
    marginTop: 4,
  },
  retryButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  retryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#14233D',
      },

  // Sharing Settings button styles
  sharingButton: {
    backgroundColor: '#14233D',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },

  sharingButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

export default DriverDashboard;