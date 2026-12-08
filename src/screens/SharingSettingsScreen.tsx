import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  getSharingSettings,
  grantSharingConsent,
  revokeSharingConsent,
} from '../services/ConsentService';

import type {
  InsuranceCompany,
  SharingConsent,
} from '../services/ConsentService';

// The dashboard supplies the shared bottom navigation.
// Keep optional standalone back navigation for existing callers.
type Props = {
  onBack?: () => void;
};

function SharingSettingsScreen({ onBack }: Props) {
  const [companies, setCompanies] = useState<InsuranceCompany[]>([]);
  const [consents, setConsents] = useState<SharingConsent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getSharingSettings();
      setCompanies(result.companies);
      setConsents(result.consents);
    } catch {
      setError('Unable to load sharing settings. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const selectedCompany = companies.find(
    company => company.id === selectedId,
  );

  const isSharing = consents.some(
    consent =>
      consent.company_id === selectedId &&
      consent.status === 'active',
  );

  const saveConsent = async (
    companyId: string,
    currentlySharing: boolean,
  ) => {
    if (saving) {
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      if (currentlySharing) {
        await revokeSharingConsent(companyId);
      } else {
        await grantSharingConsent(companyId);
      }

      // Refresh from Supabase before showing success.
      const result = await getSharingSettings();
      setCompanies(result.companies);
      setConsents(result.consents);

      setMessage(
        currentlySharing
          ? 'Sharing permission revoked successfully.'
          : 'Sharing permission granted successfully.',
      );
    } catch {
      setError(
        'Unable to update consent. Your current permission ' +
          'has not been changed on this screen. Please refresh to verify.',
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmChange = () => {
    if (!selectedCompany || saving) {
      return;
    }

    const company = selectedCompany;
    const currentlySharing = isSharing;

    Alert.alert(
      currentlySharing ? 'Revoke Consent?' : 'Grant Consent?',
      currentlySharing
        ? `Stop sharing your driving information with ${company.company_name}?`
        : `Allow ${company.company_name} to access your permitted driving information?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: currentlySharing ? 'Revoke' : 'Grant',
          style: currentlySharing ? 'destructive' : 'default',
          onPress: () => {
            saveConsent(company.id, currentlySharing);
          },
        },
      ],
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      testID="sharing-settings-screen"
    >
      <View style={styles.header}>
        {onBack && (
          <Pressable
            onPress={onBack}
            style={styles.backButton}
            accessibilityRole="button"
          >
            <View style={styles.backChevron} />
            <Text style={styles.backText}>Back to Dashboard</Text>
          </Pressable>
        )}

        <Text style={styles.eyebrow}>PRIVACY / CONSENT</Text>
        <Text style={styles.title}>Sharing Settings</Text>
        <Text style={styles.subtitle}>
          Manage which insurance companies can access your
          driving information.
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#FF6B20" />
          <Text style={styles.muted}>Loading insurers...</Text>
        </View>
      ) : (
        <>
          {error ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable
                onPress={() => loadSettings()}
                accessibilityRole="button"
              >
                <Text style={styles.retryText}>Retry / Refresh</Text>
              </Pressable>
            </View>
          ) : null}

          {message ? (
            <View style={styles.successCard}>
              <Text style={styles.successText}>{message}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Select Insurance Company
            </Text>

            {companies.length === 0 ? (
              <Text style={styles.muted}>
                No insurance companies are available yet.
              </Text>
            ) : (
              companies.map(company => {
                const active = consents.some(
                  consent =>
                    consent.company_id === company.id &&
                    consent.status === 'active',
                );

                return (
                  <Pressable
                    key={company.id}
                    style={[
                      styles.companyRow,
                      selectedId === company.id &&
                        styles.selectedCompany,
                    ]}
                    onPress={() => {
                      setSelectedId(company.id);
                      setMessage(null);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: selectedId === company.id,
                    }}
                    testID={`insurer-${company.id}`}
                  >
                    <View style={styles.companyText}>
                      <Text style={styles.companyName}>
                        {company.company_name}
                      </Text>
                      <Text style={styles.statusText}>
                        {active ? 'Sharing enabled' : 'Not sharing'}
                      </Text>
                    </View>
                    <View style={styles.selectionIndicator}>
                      {selectedId === company.id && (
                        <View style={styles.selectionDot} />
                      )}
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>

          {selectedCompany ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Sharing Permission
              </Text>

              <Text style={styles.companyName}>
                {selectedCompany.company_name}
              </Text>

              <Text
                style={[
                  styles.permissionStatus,
                  isSharing ? styles.enabled : styles.disabled,
                ]}
              >
                {isSharing ? 'Active Consent' : 'Sharing Disabled'}
              </Text>

              <Text style={styles.scopeTitle}>
                Information covered by sharing
              </Text>

              <Text style={styles.scopeText}>
                Trip records, including dates, distance,
                duration, and available driving scores.
                Detailed GPS samples are not included.
              </Text>

              <Text style={styles.noticeText}>
                Sharing is optional. You can revoke your
                permission at any time.
              </Text>

              <Pressable
                style={[
                  styles.actionButton,
                  isSharing && styles.revokeButton,
                  saving && styles.disabledButton,
                ]}
                onPress={confirmChange}
                disabled={saving}
                accessibilityRole="button"
                testID="change-consent-button"
              >
                <Text
                  style={[
                    styles.actionButtonText,
                    isSharing && styles.revokeButtonText,
                  ]}
                >
                  {saving
                    ? 'Saving...'
                    : isSharing
                      ? 'Revoke Consent'
                      : 'Grant Consent'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  header: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: -16,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    marginBottom: 16,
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
    borderColor: '#14233D',
    transform: [{ rotate: '45deg' }],
    marginLeft: 2,
  },
  backText: {
    color: '#14233D',
    fontSize: 14,
    fontWeight: '600',
  },
  eyebrow: {
    color: '#667085',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  title: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: '#14233D',
  },
  subtitle: {
    color: '#667085',
    fontSize: 14,
    lineHeight: 19,
    marginTop: 5,
  },
  center: {
    padding: 32,
    alignItems: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#14233D',
    marginBottom: 14,
  },
  companyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    borderColor: '#E4E7EC',
    borderRadius: 12,
    marginBottom: 10,
  },
  selectedCompany: {
    borderColor: '#FF6B20',
    backgroundColor: '#FFF7F1',
  },
  companyText: {
    flex: 1,
  },
  companyName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#14233D',
  },
  statusText: {
    fontSize: 13,
    color: '#667085',
    marginTop: 4,
  },
  selectionIndicator: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#FF6B20',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  selectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF6B20',
  },
  muted: {
    color: '#667085',
    fontSize: 14,
    marginTop: 8,
  },
  permissionStatus: {
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 20,
  },
  enabled: {
    color: '#15803D',
  },
  disabled: {
    color: '#667085',
  },
  scopeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#14233D',
    marginBottom: 8,
  },
  scopeText: {
    color: '#475569',
    fontSize: 14,
    lineHeight: 22,
  },
  noticeText: {
    color: '#667085',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 16,
  },
  actionButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  revokeButton: {
    backgroundColor: '#B91C1C',
  },
  disabledButton: {
    opacity: 0.5,
  },
  actionButtonText: {
    color: '#14233D',
    fontSize: 16,
    fontWeight: '700',
  },
  revokeButtonText: {
    color: '#FFFFFF',
  },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  errorText: {
    color: '#991B1B',
    lineHeight: 20,
  },
  retryText: {
    color: '#991B1B',
    fontWeight: '700',
    marginTop: 10,
  },
  successCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  successText: {
    color: '#166534',
    fontWeight: '600',
  },
});

export default SharingSettingsScreen;
