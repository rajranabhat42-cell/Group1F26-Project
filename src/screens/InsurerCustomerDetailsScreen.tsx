
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  getInsurerCustomerDetails,
  InsurerCustomerDetails,
} from '../services/InsurerCustomerService';

type Props = {
  driverId: string;
  onBack?: () => void;
};

export default function InsurerCustomerDetailsScreen({
  driverId,
  onBack,
}: Props) {
  const [details, setDetails] =
    useState<InsurerCustomerDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Prevent an older request from updating the screen.
  const requestId = useRef(0);

  const loadDetails = useCallback(async () => {
    const currentRequest = ++requestId.current;

    // Clear old information before every request.
    setDetails(null);
    setError(null);
    setLoading(true);

    try {
      const result = await getInsurerCustomerDetails(driverId);

      if (currentRequest === requestId.current) {
        setDetails(result);
      }
    } catch (err) {
      if (currentRequest === requestId.current) {
        setDetails(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load customer details.',
        );
      }
    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }, [driverId]);

  useEffect(() => {
    loadDetails();

    return () => {
      // Invalidate any request still running when the screen changes.
      requestId.current += 1;
    };
  }, [loadDetails]);

  const formatDate = (value: string | null) => {
    if (!value) {
      return 'Not available';
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? 'Not available'
      : date.toLocaleString();
  };

  const formatDistance = (value: number | null) => {
    return value === null
      ? 'Not available'
      : `${value.toFixed(2)} km`;
  };

  const formatDuration = (value: number | null) => {
    if (value === null) {
      return 'Not available';
    }

    const minutes = Math.floor(value / 60);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return hours > 0
      ? `${hours}h ${remainingMinutes}m`
      : `${minutes}m`;
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.message}>
          Loading customer details...
        </Text>
      </View>
    );
  }

  if (error || !details) {
    return (
      <View style={styles.container}>
        {onBack && (
          <TouchableOpacity
            onPress={onBack}
            style={styles.backButton}
          >
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.heading}>Customer Details</Text>

        <Text style={styles.error}>
          {error || 'Customer details are unavailable.'}
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={loadDetails}
        >
          <Text style={styles.buttonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {onBack && (
        <TouchableOpacity
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.heading}>
        Customer Driving Information
      </Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Customer Information
        </Text>

        <Text style={styles.label}>Name</Text>
        <Text style={styles.value}>
          {details.customer.full_name || 'Not available'}
        </Text>

        <Text style={styles.label}>Email</Text>
        <Text style={styles.value}>
          {details.customer.email || 'Not available'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Driving Score</Text>

        <Text style={styles.message}>
          Score information is not available yet. It will be
          integrated using the approved US09 scoring implementation.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Trip History</Text>

        {details.trips.length === 0 ? (
          <Text style={styles.message}>
            No trips available.
          </Text>
        ) : (
          details.trips.map((trip, index) => (
            <View
              key={`${trip.start_time}-${index}`}
              style={styles.trip}
            >
              <Text style={styles.tripTitle}>
                Trip {index + 1}
              </Text>

              <Text style={styles.label}>Start</Text>
              <Text style={styles.value}>
                {formatDate(trip.start_time)}
              </Text>

              <Text style={styles.label}>End</Text>
              <Text style={styles.value}>
                {formatDate(trip.end_time)}
              </Text>

              <Text style={styles.label}>Distance</Text>
              <Text style={styles.value}>
                {formatDistance(trip.distance_km)}
              </Text>

              <Text style={styles.label}>Duration</Text>
              <Text style={styles.value}>
                {formatDuration(trip.duration_seconds)}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
    padding: 20,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
  },
  heading: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    padding: 18,
    borderRadius: 12,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 10,
  },
  value: {
    fontSize: 15,
    color: '#111827',
    marginTop: 3,
  },
  message: {
    color: '#6b7280',
    marginTop: 8,
    fontSize: 14,
  },
  error: {
    color: '#dc2626',
    marginVertical: 16,
  },
  button: {
    backgroundColor: '#2563eb',
    padding: 13,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  backButton: {
    marginBottom: 18,
  },
  backText: {
    color: '#2563eb',
    fontSize: 16,
    fontWeight: '600',
  },
  trip: {
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 14,
    marginTop: 10,
    paddingBottom: 10,
  },
  tripTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2563eb',
  },
});
