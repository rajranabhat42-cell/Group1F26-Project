/**
 * File Name: RegisterScreen.tsx
 * Project: Mobile Driver Analytics System
 * Author: Raj Bahadur Bhat
 * User Story: US01 / AB#15
 */

import React, { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';

import { supabase } from '../supabase';
import { validateRegistration } from '../utils/registrationValidation';

type RegisterScreenProps = {
  onRegistered: () => void;
};

function RegisterScreen({
  onRegistered,
}: RegisterScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleRegister() {
    if (loading) return;

    // Validate before sending anything to Supabase.
    const validationError = validateRegistration(
      fullName,
      email,
      password,
    );

    if (validationError) {
      Alert.alert(
        'Invalid Registration',
        validationError,
      );
      return;
    }

    setLoading(true);

    try {
      const { data, error } =
        await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
          },
        });

      if (error) {
        Alert.alert(
          'Registration Failed',
          error.message,
        );
        return;
      }

      if (!data.user) {
        Alert.alert(
          'Registration Failed',
          'Unable to process your registration.',
        );
        return;
      }

      // Do not reveal whether an account already exists.
      Alert.alert(
        'Registration Request Received',
        'If this email is eligible for registration, ' +
          'a confirmation email will be sent. ' +
          'Please check your inbox before logging in.',
        [
          {
            text: 'Go to Login',
            onPress: onRegistered,
          },
        ],
      );
    } catch {
      Alert.alert(
        'Registration Failed',
        'Something went wrong. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <View
      style={styles.screen}
      testID="register-screen"
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}

        <View style={styles.header}>
          <Text style={styles.eyebrow}>
            DRIVER ANALYTICS / GET STARTED
          </Text>

          <Text style={styles.title}>
            Create account.
          </Text>

          <Text style={styles.subtitle}>
            A better trip starts with you.
          </Text>
        </View>

        {/* Registration form */}

        <View style={styles.content}>
          <View style={styles.formCard}>
            <Text style={styles.label}>
              Full name
            </Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your full name"
              placeholderTextColor="#98A2B3"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              autoComplete="name"
              editable={!loading}
              testID="register-name"
            />

            <Text style={styles.label}>
              Email address
            </Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor="#98A2B3"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              editable={!loading}
              testID="register-email"
            />

            <Text style={styles.label}>
              Password
            </Text>

            <TextInput
              style={styles.passwordInput}
              placeholder="Create a password"
              placeholderTextColor="#98A2B3"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              editable={!loading}
              testID="register-password"
            />

            <Text style={styles.hint}>
              Minimum 8 characters, including a
              letter and a number.
            </Text>
          </View>

          {/* Registration button */}

          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && styles.pressedButton,
              loading && styles.buttonDisabled,
            ]}
            onPress={handleRegister}
            disabled={loading}
            accessibilityRole="button"
            accessibilityState={{
              disabled: loading,
              busy: loading,
            }}
            testID="register-button"
          >
            <Text style={styles.buttonText}>
              {loading
                ? 'Creating Account...'
                : 'Register'}
            </Text>
          </Pressable>

          <Text style={styles.registrationNote}>
            Registration is for drivers only.
            Insurer accounts are assigned by an
            administrator.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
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

  hint: {
    color: '#667085',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },

  button: {
    backgroundColor: '#FF6B20',
    minHeight: 54,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },

  buttonText: {
    color: '#14233D',
    fontSize: 16,
    fontWeight: '700',
  },

  pressedButton: {
    opacity: 0.85,
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  registrationNote: {
    color: '#667085',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 16,
    paddingHorizontal: 2,
  },
});

export default RegisterScreen;