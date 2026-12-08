/**
 * File Name: ConsentingCustomersScreen.tsx
 * Project: Mobile Driver Analytics System
 * Author: Kadeema Wakha
 * User Stories: US12, US13
 *
 * Displays consenting customers and allows insurance
 * administrators to select a customer for driving analysis.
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
  TextInput,
  View,
} from 'react-native';

import {
  getConsentingCustomers,
  type ConsentingCustomer,
} from '../services/ConsentingCustomerService';

type ConsentingCustomersScreenProps = {
  onSelectCustomer?: (driverId: string) => void;
  logoutControl?: React.ReactNode;
};

const COLORS = {
  navy: '#14233D',
  orange: '#FF6B20',
  white: '#FFFFFF',
  background: '#F5F7FA',
  gray: '#667085',
  border: '#E4E7EC',
  green: '#408565',
  greenLight: '#E7F3EC',
  red: '#B42318',
};

function formatConsentDate(
  value: string,
): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Unavailable';
  }

  return date.toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    },
  );
}

function formatConsentScope(
  scope: string | null | undefined,
): string {
  if (!scope) {
    return 'Unavailable';
  }

  switch (scope) {
    case 'scores_and_trips':
      return 'Scores and trips';

    default:
      return scope;
  }
}

function SearchIcon() {
  return (
    <View style={styles.searchIcon}>
      <View style={styles.searchCircle} />
      <View style={styles.searchHandle} />
    </View>
  );
}

function RefreshIcon() {
  return (
    <Text style={styles.refreshSymbol}>
      ⟳
    </Text>
  );
}

function CustomersIcon() {
  return (
    <View style={styles.customersIcon}>
      <View style={styles.personHead} />
      <View style={styles.personBody} />
      <View style={styles.secondPersonHead} />
      <View style={styles.secondPersonBody} />
    </View>
  );
}

function ConsentingCustomersScreen({
  onSelectCustomer,
  logoutControl,
}: ConsentingCustomersScreenProps) {
  const [customers, setCustomers] =
    useState<ConsentingCustomer[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [searchQuery, setSearchQuery] =
    useState('');

  const requestId = useRef(0);

  // Retrieve customers through the existing
  // authenticated consent service.
  const loadCustomers = useCallback(async () => {
    const currentRequest =
      ++requestId.current;

    setLoading(true);
    setError(null);

    // Do not retain potentially revoked
    // customer information during refresh.
    setCustomers([]);

    try {
      const results =
        await getConsentingCustomers();

      if (
        currentRequest ===
        requestId.current
      ) {
        setCustomers(results);
      }
    } catch (err) {
      if (
        currentRequest ===
        requestId.current
      ) {
        setCustomers([]);

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve customers.',
        );
      }
    } finally {
      if (
        currentRequest ===
        requestId.current
      ) {
        setLoading(false);
      }
    }
  }, []);

  // Load customers when the screen opens.
  useEffect(() => {
    loadCustomers();

    return () => {
      requestId.current += 1;
    };
  }, [loadCustomers]);

  // Search only the customers already
  // returned by the authorized service.
  const normalizedQuery =
    searchQuery.trim().toLowerCase();

  const filteredCustomers =
    customers.filter(customer => {
      if (!normalizedQuery) {
        return true;
      }

      return (
        customer.fullName
          .toLowerCase()
          .includes(normalizedQuery) ||
        (customer.email ?? '')
          .toLowerCase()
          .includes(normalizedQuery)
      );
    });

  function renderCustomer({
    item,
  }: {
    item: ConsentingCustomer;
  }) {
    return (
      <Pressable
        style={({ pressed }) => [
          styles.customerCard,
          pressed && styles.pressed,
        ]}
        testID={`customer-${item.driverId}`}
        accessibilityRole="button"
        accessibilityLabel={`View ${item.fullName}'s driving information`}
        disabled={!onSelectCustomer}
        onPress={() =>
          onSelectCustomer?.(item.driverId)
        }
      >
        {/* Customer identity */}

        <View style={styles.cardHeader}>
          <Text style={styles.customerName}>
            {item.fullName}
          </Text>

          <View style={styles.statusBadge}>
            <View style={styles.statusDot} />

            <Text style={styles.statusText}>
              Active consent
            </Text>
          </View>
        </View>

        <Text style={styles.customerEmail}>
          {item.email || 'Email unavailable'}
        </Text>

        <View style={styles.divider} />

        {/* Consent information */}

        <View style={styles.detailsRow}>
          <View style={styles.detailColumn}>
            <Text style={styles.detailLabel}>
              Consent granted
            </Text>

            <Text style={styles.detailValue}>
              {formatConsentDate(
                item.grantedAt,
              )}
            </Text>
          </View>

          <View style={styles.detailColumn}>
            <Text style={styles.detailLabel}>
              Consent scope
            </Text>

            <Text style={styles.detailValue}>
              {formatConsentScope(
                item.scope,
              )}
            </Text>
          </View>
        </View>

        {/* Open permitted information */}

        {onSelectCustomer && (
          <>
            <View style={styles.divider} />

            <View style={styles.customerAction}>
              <Text style={styles.customerActionText}>
                View driving information
              </Text>

              <View style={styles.actionChevron} />
            </View>
          </>
        )}
      </Pressable>
    );
  }

  return (
    <View
      style={styles.container}
      testID="consenting-customers-screen"
    >
      {/* Workspace header */}

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.eyebrow}>
            INSURER WORKSPACE
          </Text>

          {logoutControl && (
            <View style={styles.logoutContainer}>
              {logoutControl}
            </View>
          )}
        </View>

        <Text style={styles.title}>
          Consenting Customers
        </Text>

        <Text style={styles.subtitle}>
          Insurance administrator dashboard
        </Text>
      </View>

      <View style={styles.content}>
        {/* Customer search */}

        {!loading &&
          !error &&
          customers.length > 0 && (
            <View style={styles.searchContainer}>
              <SearchIcon />

              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search customers"
                placeholderTextColor={COLORS.gray}
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel="Search consenting customers"
                testID="customer-search"
              />

              {searchQuery.length > 0 && (
                <Pressable
                  style={styles.clearSearchButton}
                  onPress={() =>
                    setSearchQuery('')
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  testID="clear-customer-search"
                >
                  <Text style={styles.clearSearchText}>
                    ×
                  </Text>
                </Pressable>
              )}
            </View>
          )}

        {/* Customer count and refresh */}

        <View style={styles.summaryRow}>
          <View style={styles.summaryTextContainer}>
            <Text style={styles.summaryText}>
              <Text testID="customer-count">
                {loading || error
                  ? '—'
                  : customers.length}
              </Text>

              {' '}

              {customers.length === 1
                ? 'customer'
                : 'customers'}

              {' with active consent'}
            </Text>

            {!loading &&
              !error &&
              normalizedQuery.length > 0 &&
              customers.length > 0 && (
                <Text style={styles.searchResultsText}>
                  {filteredCustomers.length}

                  {filteredCustomers.length === 1
                    ? ' matching customer'
                    : ' matching customers'}
                </Text>
              )}
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.refreshButton,
              loading && styles.disabledButton,
              pressed && styles.pressed,
            ]}
            onPress={loadCustomers}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Refresh customers"
            accessibilityState={{
              disabled: loading,
              busy: loading,
            }}
            testID="refresh-customers"
          >
            {loading ? (
              <ActivityIndicator
                size="small"
                color={COLORS.navy}
              />
            ) : (
              <RefreshIcon />
            )}
          </Pressable>
        </View>

        {/* Loading state */}

        {loading ? (
          <View
            style={styles.messageCard}
            testID="customers-loading"
          >
            <ActivityIndicator
              size="large"
              color={COLORS.orange}
            />

            <Text style={styles.messageText}>
              Loading consenting customers...
            </Text>
          </View>
        ) : error ? (
          /* Error state */

          <View
            style={styles.messageCard}
            testID="customers-error"
          >
            <View style={styles.errorIcon}>
              <Text style={styles.errorIconText}>
                !
              </Text>
            </View>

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
          /* No consenting customers */

          <View
            style={styles.messageCard}
            testID="customers-empty"
          >
            <View style={styles.emptyIconContainer}>
              <CustomersIcon />
            </View>

            <Text style={styles.emptyTitle}>
              No Consenting Customers
            </Text>

            <Text style={styles.messageText}>
              No customers currently have
              active consent for your
              insurance company.
            </Text>
          </View>
        ) : filteredCustomers.length === 0 ? (
          /* No matching search results */

          <View
            style={styles.messageCard}
            testID="customer-search-empty"
          >
            <View style={styles.emptyIconContainer}>
              <SearchIcon />
            </View>

            <Text style={styles.emptyTitle}>
              No matching customers
            </Text>

            <Text style={styles.messageText}>
              Try searching with a different
              name or email address.
            </Text>

            <Pressable
              style={styles.secondaryButton}
              onPress={() =>
                setSearchQuery('')
              }
              accessibilityRole="button"
              testID="reset-customer-search"
            >
              <Text style={styles.buttonText}>
                Clear search
              </Text>
            </Pressable>
          </View>
        ) : (
          /* Authorized customer list */

          <FlatList
            data={filteredCustomers}
            keyExtractor={item => item.driverId}
            renderItem={renderCustomer}
            contentContainerStyle={
              styles.listContent
            }
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            testID="consenting-customers-list"
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  header: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  eyebrow: {
    color: COLORS.gray,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    flexShrink: 1,
  },

  logoutContainer: {
    marginLeft: 12,
  },

  title: {
    color: COLORS.navy,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
  },

  subtitle: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 7,
  },

  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
  },

  searchContainer: {
    minHeight: 48,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginBottom: 14,
  },

  searchInput: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 15,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },

  searchIcon: {
    width: 20,
    height: 20,
    position: 'relative',
  },

  searchCircle: {
    width: 14,
    height: 14,
    borderWidth: 1.7,
    borderColor: COLORS.gray,
    borderRadius: 7,
    position: 'absolute',
    left: 0,
    top: 0,
  },

  searchHandle: {
    width: 8,
    height: 1.7,
    backgroundColor: COLORS.gray,
    borderRadius: 2,
    position: 'absolute',
    left: 11,
    top: 14,
    transform: [
      { rotate: '45deg' },
    ],
  },

  clearSearchButton: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },

  clearSearchText: {
    color: COLORS.gray,
    fontSize: 24,
  },

  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },

  summaryTextContainer: {
    flex: 1,
    marginRight: 12,
  },

  summaryText: {
    color: COLORS.navy,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },

  searchResultsText: {
    color: COLORS.gray,
    fontSize: 12,
    marginTop: 4,
  },

  refreshButton: {
    width: 42,
    height: 42,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  refreshSymbol: {
  color: COLORS.navy,
  fontSize: 28,
  lineHeight: 32,
  fontWeight: '500',
  textAlign: 'center',
},

  disabledButton: {
    opacity: 0.5,
  },

  pressed: {
    opacity: 0.8,
  },

  listContent: {
    paddingBottom: 24,
  },

  customerCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  customerName: {
    flex: 1,
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: '700',
    marginRight: 10,
  },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.greenLight,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.green,
    marginRight: 5,
  },

  statusText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },

  customerEmail: {
    color: COLORS.gray,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },

  detailsRow: {
    flexDirection: 'row',
    gap: 14,
  },

  detailColumn: {
    flex: 1,
  },

  detailLabel: {
    color: COLORS.gray,
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },

  detailValue: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },

  customerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 24,
  },

  customerActionText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },

  actionChevron: {
    width: 9,
    height: 9,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: COLORS.orange,
    transform: [
      { rotate: '45deg' },
    ],
    marginRight: 3,
  },

  messageCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    paddingHorizontal: 20,
    paddingVertical: 32,
    alignItems: 'center',
  },

  emptyIconContainer: {
    width: 64,
    height: 64,
    backgroundColor: COLORS.background,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },

  customersIcon: {
    width: 38,
    height: 38,
    position: 'relative',
  },

  personHead: {
    position: 'absolute',
    left: 7,
    top: 5,
    width: 12,
    height: 12,
    borderWidth: 1.8,
    borderColor: COLORS.gray,
    borderRadius: 6,
  },

  personBody: {
    position: 'absolute',
    left: 1,
    top: 22,
    width: 24,
    height: 13,
    borderWidth: 1.8,
    borderColor: COLORS.gray,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },

  secondPersonHead: {
    position: 'absolute',
    left: 24,
    top: 7,
    width: 9,
    height: 9,
    borderWidth: 1.6,
    borderColor: COLORS.gray,
    borderRadius: 5,
  },

  secondPersonBody: {
    position: 'absolute',
    left: 28,
    top: 23,
    width: 9,
    height: 12,
    borderRightWidth: 1.6,
    borderTopWidth: 1.6,
    borderBottomWidth: 1.6,
    borderColor: COLORS.gray,
    borderTopRightRadius: 7,
    borderBottomRightRadius: 3,
  },

  emptyTitle: {
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },

  messageText: {
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 10,
  },

  errorIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FEECEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  errorIconText: {
    color: COLORS.red,
    fontSize: 24,
    fontWeight: '700',
  },

  errorTitle: {
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },

  errorText: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 10,
  },

  retryButton: {
    backgroundColor: COLORS.orange,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 11,
    marginTop: 18,
    alignItems: 'center',
  },

  secondaryButton: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 11,
    marginTop: 18,
    alignItems: 'center',
  },

  buttonText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: '700',
  },
});

export default ConsentingCustomersScreen;