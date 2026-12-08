/**
 * File Name: LogoutButton.tsx
 * Project: Mobile Driver Analytics System
 * Description: Authenticated logout control.
 */

import React, { useState } from 'react';

import {
  Alert,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type {
  SupabaseClient,
} from '@supabase/supabase-js';

import { logout } from '../auth/logout';

type LogoutButtonProps = {
  supabase: SupabaseClient;
  compact?: boolean;
};

export default function LogoutButton({
  supabase,
  compact = false,
}: LogoutButtonProps) {
  const [loading, setLoading] =
    useState(false);

  const handleLogout = async () => {
    if (loading) {
      return;
    }

    setLoading(true);

    try {
      await logout(supabase);
    } catch (error) {
      Alert.alert(
        'Logout failed',
        error instanceof Error
          ? error.message
          : 'Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Log out"
      accessibilityState={{
        disabled: loading,
        busy: loading,
      }}
      onPress={handleLogout}
      disabled={loading}
      style={({ pressed }) => [
        compact
          ? styles.compactButton
          : styles.button,
        pressed && styles.pressed,
        loading && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color="#14233D"
        />
      ) : (
        <View style={styles.buttonContent}>
          <Text
            style={
              compact
                ? styles.compactText
                : styles.text
            }
          >
            Log out
          </Text>

          {compact && (
            <View style={styles.logoutIcon}>
              <View style={styles.logoutDoor} />
              <View style={styles.logoutLine} />
              <View style={styles.logoutArrow} />
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#F5F7FA',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  compactButton: {
    paddingHorizontal: 2,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },

  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  text: {
    color: '#14233D',
    fontSize: 15,
    fontWeight: '600',
  },

  compactText: {
    color: '#14233D',
    fontSize: 13,
    fontWeight: '600',
  },

  pressed: {
    opacity: 0.7,
  },

  disabled: {
    opacity: 0.5,
  },

  logoutIcon: {
    width: 16,
    height: 16,
    position: 'relative',
  },

  logoutDoor: {
    position: 'absolute',
    left: 0,
    top: 1,
    width: 7,
    height: 14,
    borderLeftWidth: 1.5,
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#14233D',
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },

  logoutLine: {
    position: 'absolute',
    left: 5,
    top: 7,
    width: 10,
    height: 1.5,
    backgroundColor: '#14233D',
  },

  logoutArrow: {
    position: 'absolute',
    right: 1,
    top: 4,
    width: 7,
    height: 7,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: '#14233D',
    transform: [
      { rotate: '45deg' },
    ],
  },
});