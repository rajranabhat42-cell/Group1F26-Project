/**
 * File Name: TripComparisonScreen.tsx
 * Project: Mobile Driver Analytics System
 * Author: Jacob Fonseca
 * Description: Lets a driver pick two of their saved trips and compare
 * the same statistics side by side.
 * User Story: US10 / AB#55
 * Task: AB#60
 *
 * @format
 */

import React, { useEffect, useRef, useState } from 'react';
import {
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

export const COMPARISON_LOAD_ERROR =
  'Could not load these trips for comparison.';

type ComparisonState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rows: ComparisonRow[]; labels: [string, string] };

type TripComparisonScreenProps = {
  trips: TripHistoryItem[];
  isLoadingTrips?: boolean;
  tripsError?: string | null;
  onRetryTrips?: () => void;
  loadTrip: (tripId: string) => Promise<ComparedTrip>;
  onBack: () => void;
};

function formatTripLabel(trip: TripHistoryItem): string {
  return new Date(trip.startedAt).toLocaleString();
}

function TripComparisonScreen({
  trips,
  isLoadingTrips = false,
  tripsError = null,
  onRetryTrips,
  loadTrip,
  onBack,
}: TripComparisonScreenProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<ComparisonState>({
    status: 'idle',
  });

  // Only the latest comparison request may update the screen.
  const requestRef = useRef(0);

  useEffect(() => {
    return () => {
      requestRef.current += 1;
    };
  }, []);

  const toggleTrip = (tripId: string) => {
    requestRef.current += 1;
    setComparison({ status: 'idle' });
    setSelectedIds(current => {
      if (current.includes(tripId)) {
        return current.filter(id => id !== tripId);
      }

      return current.length < 2 ? [...current, tripId] : current;
    });
  };

  const runComparison = async () => {
    const [firstId, secondId] = selectedIds;

    if (!firstId || !secondId || firstId === secondId) {
      return;
    }

    const request = ++requestRef.current;
    setComparison({ status: 'loading' });

    try {
      const [first, second] = await Promise.all([
        loadTrip(firstId),
        loadTrip(secondId),
      ]);

      if (request !== requestRef.current) {
        return;
      }

      setComparison({
        status: 'ready',
        rows: compareTrips(first, second),
        labels: [formatTripLabel(first.trip), formatTripLabel(second.trip)],
      });
    } catch {
      if (request === requestRef.current) {
        setComparison({ status: 'error', message: COMPARISON_LOAD_ERROR });
      }
    }
  };

  const canCompare =
    selectedIds.length === 2 && comparison.status !== 'loading';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="trip-comparison-screen"
    >
      <Pressable
        style={styles.backButton}
        onPress={onBack}
        accessibilityRole="button"
        testID="back-from-comparison"
      >
        <Text style={styles.buttonText}>Back to Dashboard</Text>
      </Pressable>

      <Text style={styles.title}>Compare Trips</Text>
      <Text style={styles.subtitle}>
        Choose two of your saved trips to compare.
      </Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Your Trips</Text>

        {isLoadingTrips ? (
          <Text style={styles.placeholder} testID="comparison-trips-loading">
            Loading trips...
          </Text>
        ) : tripsError ? (
          <View>
            <Text style={styles.errorText} testID="comparison-trips-error">
              {tripsError}
            </Text>

            {onRetryTrips && (
              <Pressable
                style={styles.retryButton}
                onPress={onRetryTrips}
                accessibilityRole="button"
                testID="retry-comparison-trips"
              >
                <Text style={styles.buttonText}>Retry</Text>
              </Pressable>
            )}
          </View>
        ) : trips.length < 2 ? (
          <Text style={styles.placeholder} testID="comparison-empty">
            You need at least two saved trips to compare.
          </Text>
        ) : (
          trips.map(trip => {
            const position = selectedIds.indexOf(trip.id);
            const isSelected = position >= 0;

            return (
              <Pressable
                key={trip.id}
                style={[styles.tripOption, isSelected && styles.selectedTrip]}
                onPress={() => toggleTrip(trip.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                testID={`compare-trip-${trip.id}`}
              >
                <Text style={styles.tripDate}>{formatTripLabel(trip)}</Text>
                <Text style={styles.tripInfo}>
                  {`Distance: ${formatTripDistance(trip.distanceKm)}`}
                </Text>
                {isSelected && (
                  <Text style={styles.selectedText}>
                    {`Selected as Trip ${position + 1}`}
                  </Text>
                )}
              </Pressable>
            );
          })
        )}

        {trips.length >= 2 && !isLoadingTrips && !tripsError && (
          <Pressable
            style={[styles.compareButton, !canCompare && styles.disabled]}
            onPress={runComparison}
            disabled={!canCompare}
            accessibilityRole="button"
            testID="compare-selected-trips"
          >
            <Text style={styles.buttonText}>
              {selectedIds.length === 2
                ? 'Compare Trips'
                : `Select ${2 - selectedIds.length} more`}
            </Text>
          </Pressable>
        )}
      </View>

      {comparison.status === 'loading' && (
        <View style={styles.card}>
          <Text style={styles.placeholder} testID="comparison-loading">
            Loading comparison...
          </Text>
        </View>
      )}

      {comparison.status === 'error' && (
        <View style={styles.card}>
          <Text style={styles.errorText} testID="comparison-error">
            {comparison.message}
          </Text>
          <Pressable
            style={styles.retryButton}
            onPress={runComparison}
            accessibilityRole="button"
            testID="retry-comparison"
          >
            <Text style={styles.buttonText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {comparison.status === 'ready' && (
        <View style={styles.card} testID="comparison-results">
          <Text style={styles.sectionTitle}>Comparison</Text>

          <View style={styles.row}>
            <Text style={[styles.cell, styles.labelCell]}>Statistic</Text>
            <Text style={[styles.cell, styles.headerCell]}>
              {`Trip 1\n${comparison.labels[0]}`}
            </Text>
            <Text style={[styles.cell, styles.headerCell]}>
              {`Trip 2\n${comparison.labels[1]}`}
            </Text>
          </View>

          {comparison.rows.map(row => (
            <View
              key={row.key}
              style={styles.row}
              testID={`comparison-row-${row.key}`}
            >
              <Text style={[styles.cell, styles.labelCell]}>{row.label}</Text>
              <Text style={styles.cell}>{row.first}</Text>
              <Text style={styles.cell}>{row.second}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

// Matches the Trip Details and dashboard styles.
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
  buttonText: {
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
  tripOption: {
    backgroundColor: '#F5F0E8',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E3D9CC',
  },
  selectedTrip: {
    borderColor: '#FF6B20',
    borderWidth: 2,
  },
  tripDate: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3E2C23',
  },
  tripInfo: {
    fontSize: 14,
    color: '#7A6555',
    marginTop: 4,
  },
  selectedText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#B94B12',
    marginTop: 8,
  },
  compareButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  disabled: {
    opacity: 0.5,
  },
  row: {
    flexDirection: 'row',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E3D9CC',
  },
  cell: {
    flex: 1,
    fontSize: 14,
    color: '#3E2C23',
    paddingRight: 8,
  },
  labelCell: {
    color: '#7A6555',
  },
  headerCell: {
    fontWeight: '600',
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

export default TripComparisonScreen;
