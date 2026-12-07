
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { supabase } from '../supabase';
import {
  processTripEvents,
  type ProcessResult,
} from '../services/DrivingEventService';

type Props = {
  tripId: string;
  onClose: () => void;
};

type EventType =
  | 'speeding'
  | 'harsh_braking'
  | 'rapid_acceleration';

interface EventRow {
  id: string;
  event_type: EventType;
  occurred_at: string;
  latitude: number | null;
  longitude: number | null;
  measured_value: number;
  unit: string;
  threshold: number;
}

const COLORS = {
  background: '#F5F7FA',
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  gray: '#667085',
  border: '#E4E7EC',
  red: '#B3261E',
  warningBackground: '#FFF4D6',
  warningText: '#7A5B00',
};

const EVENT_TYPES: EventType[] = [
  'speeding',
  'harsh_braking',
  'rapid_acceleration',
];

const EVENT_LABELS: Record<EventType, string> = {
  speeding: 'Speeding',
  harsh_braking: 'Harsh Braking',
  rapid_acceleration: 'Rapid Acceleration',
};

export default function TripEventsScreen({
  tripId,
  onClose,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [result, setResult] =
    useState<ProcessResult | null>(null);
  const [
    speedLimitUnavailable,
    setSpeedLimitUnavailable,
  ] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    setEvents([]);
    setResult(null);
    setSpeedLimitUnavailable(false);

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw new Error('Please sign in again.');
      }

      // Verify trip ownership.
      const { data: trip, error: tripError } =
        await supabase
          .from('trips')
          .select('id')
          .eq('id', tripId)
          .eq('driver_id', userData.user.id)
          .maybeSingle();

      if (tripError || !trip) {
        throw new Error(
          'The selected trip could not be found.',
        );
      }

      // Analyze and save detected driving events.
      const processResult =
        await processTripEvents(tripId);

      setResult(processResult);

      if (
        processResult.status === 'no_samples' ||
        processResult.status === 'insufficient_data'
      ) {
        return;
      }

      // Retrieve saved events in chronological order.
      const allEvents: EventRow[] = [];
      const PAGE_SIZE = 500;
      let offset = 0;

      while (true) {
        const { data, error: eventsError } =
          await supabase
            .from('trip_events')
            .select('id, event_type, occurred_at, latitude, longitude, measured_value, unit, threshold')
            .eq('trip_id', tripId)
            .order('occurred_at', { ascending: true })
            .order('id', { ascending: true })
            .range(offset, offset + PAGE_SIZE - 1);

        if (eventsError) {
          throw new Error(
            `Unable to load events: ${eventsError.message}`,
          );
        }

        const batch = (data ?? []) as EventRow[];
        allEvents.push(...batch);

        if (batch.length < PAGE_SIZE) {
          break;
        }

        offset += batch.length;
      }

      setEvents(allEvents);

      // Check whether road speed limits are available.
      const { count, error: countError } =
        await supabase
          .from('trip_samples')
          .select('id', {
            count: 'exact',
            head: true,
          })
          .eq('trip_id', tripId)
          .not('road_speed_limit_kmh', 'is', null)
          .not('speed_limit_source', 'is', null);

      if (countError) {
        throw new Error(
          `Unable to check speed-limit data: ${countError.message}`,
        );
      }

      setSpeedLimitUnavailable((count ?? 0) === 0);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Something went wrong.',
      );
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const countEvents = (type: EventType): number =>
    events.filter(
      event => event.event_type === type,
    ).length;

  const backButton = (
    <TouchableOpacity
      style={styles.backButton}
      onPress={onClose}
      accessibilityRole="button"
      testID="close-trip-events"
    >
      <Text style={styles.backButtonText}>
        Return to Dashboard
      </Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator
          size="large"
          color={COLORS.orange}
        />
        <Text style={styles.muted}>
          Analyzing your driving events...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>
          Unable to Load Driving Events
        </Text>

        <Text style={styles.errorMessage}>
          {error}
        </Text>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={loadEvents}
        >
          <Text style={styles.primaryButtonText}>
            Try Again
          </Text>
        </TouchableOpacity>

        {backButton}
      </View>
    );
  }

  const insufficientData =
    result?.status === 'no_samples' ||
    result?.status === 'insufficient_data';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text style={styles.subtitle}>
          TRIP ANALYSIS
        </Text>

        <Text style={styles.title}>
          Driving Events
        </Text>

        <Text style={styles.description}>
          Review important events detected during
          your recorded trip.
        </Text>
      </View>

      {insufficientData ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            Not Enough Trip Data
          </Text>

          <Text style={styles.muted}>
            At least two valid GPS measurements
            are required to analyze driving events.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.summaryRow}>
            {EVENT_TYPES.map(type => (
              <View
                key={type}
                style={styles.summaryCard}
              >
                <Text style={styles.summaryNumber}>
                  {countEvents(type)}
                </Text>

                <Text style={styles.summaryLabel}>
                  {EVENT_LABELS[type]}
                </Text>
              </View>
            ))}
          </View>

          {speedLimitUnavailable && (
            <View style={styles.warning}>
              <Text style={styles.warningTitle}>
                Speed Limit Data Unavailable
              </Text>

              <Text style={styles.warningText}>
                Speeding could not be evaluated
                reliably because road speed-limit
                measurements are unavailable.
              </Text>
            </View>
          )}

          <Text style={styles.sectionTitle}>
            Event Timeline
          </Text>

          {events.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                No Events Detected
              </Text>

              <Text style={styles.muted}>
                No harsh braking, rapid acceleration,
                or speeding events were detected
                using the available measurements.
              </Text>
            </View>
          ) : (
            events.map(event => (
              <View
                key={event.id}
                style={styles.eventCard}
              >
                <View style={styles.eventHeader}>
                  <View style={styles.eventIndicator} />

                  <Text style={styles.eventTitle}>
                    {EVENT_LABELS[event.event_type]}
                  </Text>
                </View>

                <Text style={styles.eventDate}>
                  {new Date(
                    event.occurred_at,
                  ).toLocaleString()}
                </Text>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Measured Value
                  </Text>

                  <Text style={styles.detailValue}>
                    {event.measured_value.toFixed(1)}{' '}
                    {event.unit}
                  </Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Detection Threshold
                  </Text>

                  <Text style={styles.detailValue}>
                    {event.threshold.toFixed(1)}{' '}
                    {event.unit}
                  </Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    GPS Location
                  </Text>

                  <Text style={styles.detailValue}>
                    {event.latitude !== null &&
                    event.longitude !== null
                      ? `${event.latitude.toFixed(5)}, ${event.longitude.toFixed(5)}`
                      : 'Unavailable'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </>
      )}

      {backButton}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },
  header: {
    marginBottom: 24,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.orange,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.navy,
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: COLORS.gray,
    lineHeight: 21,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    paddingVertical: 18,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryNumber: {
    fontSize: 28,
    color: COLORS.orange,
    fontWeight: '800',
  },
  summaryLabel: {
    fontSize: 11,
    textAlign: 'center',
    color: COLORS.navy,
    marginTop: 6,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 18,
    color: COLORS.navy,
    fontWeight: '700',
    marginBottom: 14,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    fontSize: 17,
    color: COLORS.navy,
    fontWeight: '700',
    marginBottom: 8,
  },
  muted: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    textAlign: 'center',
  },
  warning: {
    backgroundColor: COLORS.warningBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  warningTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.warningText,
    marginBottom: 6,
  },
  warningText: {
    fontSize: 13,
    color: COLORS.warningText,
    lineHeight: 20,
  },
  eventCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  eventHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  eventIndicator: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.orange,
    marginRight: 10,
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.navy,
  },
  eventDate: {
    fontSize: 13,
    color: COLORS.gray,
    marginBottom: 14,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
  },
  detailLabel: {
    fontSize: 13,
    color: COLORS.gray,
    flex: 1,
  },
  detailValue: {
    fontSize: 13,
    color: COLORS.navy,
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
  },
  errorTitle: {
    fontSize: 19,
    color: COLORS.red,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: 14,
    color: COLORS.gray,
    textAlign: 'center',
    marginBottom: 20,
  },
  primaryButton: {
    backgroundColor: COLORS.orange,
    paddingVertical: 14,
    paddingHorizontal: 30,
    borderRadius: 12,
    marginTop: 8,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  backButton: {
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 18,
  },
  backButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
  },
});

