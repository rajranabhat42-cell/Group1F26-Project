
/**
 * File Name: ConsentingCustomersScreen.tsx
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Story: US12 / AB#57
 * Task: AB#70
 *
 * Displays customers who have active consent
 * for the authenticated insurance administrator.
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  getConsentingCustomers,
  type ConsentingCustomer,
} from '../services/ConsentingCustomerService';

function ConsentingCustomersScreen() {
  const [customers, setCustomers] = useState<
    ConsentingCustomer[]
  >([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(
    null,
  );

  const requestId = useRef(0);

  // Retrieve customers from Supabase.
  const loadCustomers = useCallback(async () => {
    const currentRequest = ++requestId.current;

    setLoading(true);
    setError(null);
    setCustomers([]);

    try {
      const results = await getConsentingCustomers();

      if (currentRequest === requestId.current) {
        setCustomers(results);
      }
    } catch (err) {
      if (currentRequest === requestId.current) {
        setCustomers([]);

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve customers.',
        );
      }
    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false);
      }
    }
  }, []);

  // Load customers when the screen opens.
  useEffect(() => {
    void loadCustomers();

    return () => {
      requestId.current += 1;
    };
  }, [loadCustomers]);

  // Convert consent timestamp into a readable date.
  const formatConsentDate = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Unavailable';
    }

    return date.toLocaleDateString();
  };

  // Display an individual customer.
  const renderCustomer = ({
    item,
  }: {
    item: ConsentingCustomer;
  }) => (
    <View
      style={styles.customerCard}
      testID={`customer-${item.driverId}`}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.customerName}>
          {item.fullName}
        </Text>

        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>
            Active
          </Text>
        </View>
      </View>

      <Text style={styles.customerEmail}>
        {item.email || 'Email unavailable'}
      </Text>

      <View style={styles.divider} />

      <Text style={styles.detailLabel}>
        Consent Granted
      </Text>

      <Text style={styles.detailValue}>
        {formatConsentDate(item.grantedAt)}
      </Text>

      <Text style={styles.detailLabel}>
        Consent Scope
      </Text>

      <Text style={styles.detailValue}>
        {item.scope || 'Unavailable'}
      </Text>
    </View>
  );

  return (
    <View
      style={styles.container}
      testID="consenting-customers-screen"
    >
      <Text style={styles.title}>
        Consenting Customers
      </Text>

      <Text style={styles.subtitle}>
        Insurance Administrator Dashboard
      </Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>
          Active Consenting Customers
        </Text>

        <Text
          style={styles.summaryCount}
          testID="customer-count"
        >
          {loading || error ? '—' : customers.length}
        </Text>
      </View>

      <Pressable
        style={[
          styles.refreshButton,
          loading && styles.disabledButton,
        ]}
        onPress={loadCustomers}
        disabled={loading}
        accessibilityRole="button"
        testID="refresh-customers"
      >
        <Text style={styles.buttonText}>
          {loading ? 'Loading...' : 'Refresh Customers'}
        </Text>
      </Pressable>

      {loading ? (
        <View
          style={styles.messageContainer}
          testID="customers-loading"
        >
          <ActivityIndicator
            size="large"
            color="#3E2C23"
          />

          <Text style={styles.messageText}>
            Loading consenting customers...
          </Text>
        </View>
      ) : error ? (
        <View
          style={styles.messageContainer}
          testID="customers-error"
        >
          <Text style={styles.errorTitle}>
            Unable to Load Customers
          </Text>

          <Text style={styles.errorText}>
            {error}
          </Text>

          <Pressable
            style={styles.retryButton}
            onPress={loadCustomers}
            accessibilityRole="button"
            testID="retry-customers"
          >
            <Text style={styles.buttonText}>
              Try Again
            </Text>
          </Pressable>
        </View>
      ) : customers.length === 0 ? (
        <View
          style={styles.messageContainer}
          testID="customers-empty"
        >
          <Text style={styles.emptyTitle}>
            No Consenting Customers
          </Text>

          <Text style={styles.messageText}>
            No customers currently have active consent
            for your insurance company.
          </Text>
        </View>
      ) : (
        <FlatList
          data={customers}
          keyExtractor={item => item.driverId}
          renderItem={renderCustomer}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          testID="consenting-customers-list"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F0E8',
    padding: 20,
  },

  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#3E2C23',
    marginTop: 20,
    marginBottom: 6,
  },

  subtitle: {
    fontSize: 14,
    color: '#7A6555',
    marginBottom: 24,
  },

  summaryCard: {
    backgroundColor: '#3E2C23',
    padding: 20,
    borderRadius: 12,
    marginBottom: 16,
  },

  summaryLabel: {
    color: '#E3D9CC',
    fontSize: 14,
    fontWeight: '500',
  },

  summaryCount: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '700',
    marginTop: 8,
  },

  refreshButton: {
    backgroundColor: '#7A6555',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 20,
  },

  disabledButton: {
    opacity: 0.6,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  listContent: {
    paddingBottom: 24,
  },

  customerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E3D9CC',
    padding: 18,
    marginBottom: 14,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  customerName: {
    flex: 1,
    fontSize: 19,
    fontWeight: '700',
    color: '#3E2C23',
    marginRight: 8,
  },

  customerEmail: {
    fontSize: 14,
    color: '#7A6555',
    marginTop: 6,
  },

  statusBadge: {
    backgroundColor: '#E3F2E5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },

  statusText: {
    color: '#287D3C',
    fontSize: 12,
    fontWeight: '600',
  },

  divider: {
    height: 1,
    backgroundColor: '#E3D9CC',
    marginVertical: 14,
  },

  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#7A6555',
    marginBottom: 4,
  },

  detailValue: {
    fontSize: 15,
    color: '#3E2C23',
    marginBottom: 12,
  },

  messageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  messageText: {
    fontSize: 14,
    color: '#7A6555',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 22,
  },

  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#3E2C23',
    textAlign: 'center',
  },

  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#C0392B',
    textAlign: 'center',
  },

  errorText: {
    color: '#C0392B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 12,
  },

  retryButton: {
    backgroundColor: '#3E2C23',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 20,
  },
});

export default ConsentingCustomersScreen;
