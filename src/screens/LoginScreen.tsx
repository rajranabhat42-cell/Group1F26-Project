/**
 * File Name: LoginScreen.tsx
 * Project: Mobile Driver Analytics System
 * Description: Driver login interface with input validation.
 * User Story: US02 / AB#16
 * Task: AB#21, AB#22
 *
 * @format
 */

import React, { useState } from 'react';

import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { supabase } from '../supabase';

function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const { error: authError } =
        await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password: password,
        });

      if (authError) {
        setError(authError.message);
        return;
      }

      // Successful login and role-based navigation
      // are handled by App.tsx.
    } catch {
      setError('Unable to log in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container} testID="login-screen">
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}

        <View style={styles.header}>
          <Text style={styles.eyebrow}>
            DRIVER ANALYTICS / WELCOME BACK
          </Text>

          <Text style={styles.title}>
            Log in.
          </Text>

          <Text style={styles.subtitle}>
            Your journeys, in one place.
          </Text>
        </View>

        {/* Login form */}

        <View style={styles.content}>
          <View style={styles.formCard}>
            <Text style={styles.label}>
              Email address
            </Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor="#98A2B3"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              editable={!loading}
              testID="login-email"
            />

            <Text style={styles.label}>
              Password
            </Text>

            <TextInput
              style={styles.passwordInput}
              placeholder="Enter your password"
              placeholderTextColor="#98A2B3"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              editable={!loading}
              testID="login-password"
            />
          </View>

          {/* Validation error */}

          {error ? (
            <View style={styles.errorContainer}>
              <Text
                style={styles.errorText}
                testID="login-error"
              >
                {error}
              </Text>
            </View>
          ) : null}

          {/* Login button */}

          <Pressable
            style={({ pressed }) => [
              styles.loginButton,
              pressed && styles.pressedButton,
              loading && styles.disabledButton,
            ]}
            onPress={handleLogin}
            disabled={loading}
            accessibilityRole="button"
            accessibilityState={{
              disabled: loading,
              busy: loading,
            }}
            testID="login-button"
          >
            <Text style={styles.loginButtonText}>
              {loading ? 'Logging in...' : 'Log In'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
  },

  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 28,
  },

  eyebrow: {
    color: '#667085',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 14,
  },

  title: {
    color: '#14233D',
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1,
    marginBottom: 8,
  },

  subtitle: {
    color: '#667085',
    fontSize: 16,
    lineHeight: 24,
  },

  content: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },

  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
  },

  label: {
    color: '#14233D',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 12,
  },

  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E7EC',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    minHeight: 54,
    fontSize: 15,
    color: '#14233D',
    marginBottom: 20,
  },

  passwordInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E7EC',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    minHeight: 54,
    fontSize: 15,
    color: '#14233D',
  },

  errorContainer: {
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },

  errorText: {
    color: '#B42318',
    fontSize: 13,
    lineHeight: 20,
  },

  loginButton: {
    backgroundColor: '#FF6B20',
    minHeight: 54,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },

  loginButtonText: {
    color: '#14233D',
    fontSize: 16,
    fontWeight: '700',
  },

  pressedButton: {
    opacity: 0.85,
  },

  disabledButton: {
    opacity: 0.6,
  },
});

export default LoginScreen;