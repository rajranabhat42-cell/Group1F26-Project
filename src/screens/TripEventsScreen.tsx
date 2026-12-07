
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
import { processTripEvents } from '../services/DrivingEventService';

type Props = {
  tripId?: string;
  route?: { params?: { tripId?: string } };
  onClose?: () => void;
};

type EventRow = {
  id: string;
  event_type: 'speeding' | 'harsh_braking' | 'rapid_acceleration';
  occurred_at: string;
  latitude: number | null;
  longitude: number | null;
  measured_value: number;
  unit: string;
  threshold: number;
};

type Message = 'insufficient' | null;

const LABELS = {
  speeding: 'Speeding',
  harsh_braking: 'Harsh braking',
  rapid_acceleration: 'Rapid acceleration',
} as const;

const COLORS = {
  white: '#FFFFFF',
  background: '#F5F7FA',
  navy: '#14233D',
  orange: '#FF6B20',
  red: '#B3261E',
  yellowBg: '#FFF4D6',
  yellowText: '#7A5B00',
};

export default function TripEventsScreen({
  tripId,
  route,
  onClose,
}: Props) {
  const id = tripId ?? route?.params?.tripId;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [message, setMessage] = useState<Message>(null);
  const [noSpeedLimit, setNoSpeedLimit] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setEvents([]);
      setError('No trip was selected.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setEvents([]);
      setMessage(null);
      setNoSpeedLimit(false);

      // 1. Check the logged-in driver.
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw new Error('Please log in again.');
      }

      // 2. Verify that the selected trip belongs to this driver.
      const { data: trip, error: tripError } = await supabase
        .from('trips')
        .select('id')
        .eq('id', id)
        .eq('driver_id', userData.user.id)
        .maybeSingle();

      if (tripError || !trip) {
        throw new Error('This trip could not be found.');
      }

      // 3. Detect and save events for this trip.
      const result = await processTripEvents(id);

      if (
        result.status === 'no_samples' ||
        result.status === 'insufficient_data'
      ) {
        setMessage('insufficient');
        return;
      }

      // 4. Retrieve saved events in chronological order.
      const { data: rows, error: eventsError } = await supabase
        .from('trip_events')
        .select('*')
        .eq('trip_id', id)
        .order('occurred_at', { ascending: true });

      if (eventsError) {
        throw new Error(
          `Could not load driving events: ${eventsError.message}`,
        );
      }

      setEvents((rows ?? []) as EventRow[]);

      // 5. Check whether valid speed-limit measurements are available.
      const { count, error: countError } = await supabase
        .from('trip_samples')
        .select('id', { count: 'exact', head: true })
        .eq('trip_id', id)
        .not('road_speed_limit_kmh', 'is', null);

      if (countError) {
        throw new Error(
          `Could not check speed-limit availability: ${countError.message}`,
        );
      }

      setNoSpeedLimit((count ?? 0) === 0);
    } catch (e) {
      setEvents([]);
      setError(
        e instanceof Error ? e.message : 'Something went wrong.',
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const count = (type: EventRow['event_type']) =>
    events.filter(event => event.event_type === type).length;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.orange} />
        <Text style={styles.muted}>Loading driving events...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>

        <TouchableOpacity style={styles.button} onPress={load}>
          <Text style={styles.buttonText}>Try again</Text>
        </TouchableOpacity>

        {onClose && (
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={onClose}
          >
            <Text style={styles.secondaryButtonText}>Done</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>Driving events</Text>

      {message === 'insufficient' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Not enough trip data</Text>
          <Text style={styles.muted}>
            This trip does not have enough saved measurements to check
            for driving events. At least two measurements are required.
          </Text>
        </View>
      )}

      {message === null && (
        <>
          <View style={styles.countRow}>
            {(
              [
                'speeding',
                'harsh_braking',
                'rapid_acceleration',
              ] as const
            ).map(type => (
              <View key={type} style={styles.countCard}>
                <Text style={styles.countNumber}>{count(type)}</Text>
                <Text style={styles.countLabel}>
                  {LABELS[type]}
                </Text>
              </View>
            ))}
          </View>

          {noSpeedLimit && (
            <View style={styles.warning}>
              <Text style={styles.warningText}>
                Speed-limit data is unavailable for this trip.
                Speeding could not be evaluated reliably.
              </Text>
            </View>
          )}

          {events.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>No events detected</Text>
              <Text style={styles.muted}>
                No speeding, harsh braking or rapid acceleration
                events were detected using the available measurements.
              </Text>
            </View>
          ) : (
            events.map(event => (
              <View key={event.id} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {LABELS[event.event_type]}
                </Text>

                <Text style={styles.line}>
                  Time:{' '}
                  {new Date(event.occurred_at).toLocaleString()}
                </Text>

                <Text style={styles.line}>
                  Measured: {event.measured_value.toFixed(1)}{' '}
                  {event.unit}
                </Text>

                <Text style={styles.line}>
                  Detection threshold: {event.threshold}{' '}
                  {event.unit}
                </Text>

                <Text style={styles.line}>
                  Location:{' '}
                  {event.latitude !== null &&
                  event.longitude !== null
                    ? `${event.latitude.toFixed(5)}, ${event.longitude.toFixed(5)}`
                    : 'Not available'}
                </Text>
              </View>
            ))
          )}
        </>
      )}

      {onClose && (
        <TouchableOpacity style={styles.button} onPress={onClose}>
          <Text style={styles.buttonText}>Done</Text>
        </TouchableOpacity>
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
    padding: 16,
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 12,
  },
  countRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  countCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  countNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.orange,
  },
  countLabel: {
    fontSize: 12,
    color: COLORS.navy,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 4,
  },
  line: {
    fontSize: 14,
    color: COLORS.navy,
    marginTop: 2,
  },
  muted: {
    fontSize: 14,
    color: '#5B6678',
    marginTop: 4,
  },
  warning: {
    backgroundColor: COLORS.yellowBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  warningText: {
    color: COLORS.yellowText,
    fontSize: 14,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
  },
  button: {
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 16,
  },
  secondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginTop: 8,
  },
  secondaryButtonText: {
    color: COLORS.navy,
    fontWeight: '700',
    fontSize: 16,
  },
});
