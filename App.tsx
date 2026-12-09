import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import type { Session } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

import { supabase } from './src/supabase';

import RegisterScreen from './src/screens/RegisterScreen';
import LoginScreen from './src/screens/LoginScreen';
import DriverDashboard from './src/screens/DriverDashboard';
import TripDetailsScreen from './src/screens/TripDetailsScreen';
import TripEventsScreen from './src/screens/TripEventsScreen';
import ActiveTripScreen from './src/screens/ActiveTripScreen';
import ConsentingCustomersScreen from './src/screens/ConsentingCustomersScreen';
import InsurerCustomerDetailsScreen from './src/screens/InsurerCustomerDetailsScreen';

import LogoutButton from './src/components/LogoutButton';

import {
  getUserProfile,
  type UserProfile,
} from './src/services/UserProfileService';

import {
  getTripHistory,
  getTripSamples,
  type TripHistoryItem,
} from './src/services/TripHistoryService';

import type {
  DrivingSample,
} from './src/services/TripRecordingManager';

import {
  TripRecordingService,
} from './src/services/TripRecordingService';

import type {
  LocationTrackingError,
} from './src/services/TripLocationTracker';

import {
  checkLocationAvailability,
} from './src/services/locationAvailability';

import {
  saveRecordedTrip,
  type TripSaveRequest,
  type SavedRecordingStatus,
} from './src/services/TripPersistenceService';

import {
  storePendingTrip,
  loadPendingTrip,
  clearPendingTrip,
} from './src/services/TripPendingStorage';

type TripDisplayStatus =
  | 'idle'
  | 'recording'
  | 'stopped';

type TripSaveStatus =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'failed';

type ProfileResult = {
  userId: string;
  attempt: number;
  profile: UserProfile | null;
  error: string | null;
};

const LOCATION_DISABLED_MESSAGE =
  'Android Location is turned off. GPS measurements may be interrupted. ' +
  'Enable Location in Settings to continue collecting driving data.';

function App() {
  const [session, setSession] =
    useState<Session | null>(null);

  // US12: Authenticated user role.
  const [profileResult, setProfileResult] =
    useState<ProfileResult | null>(null);

  const [profileAttempt, setProfileAttempt] =
    useState(0);

  // US13: Selected consenting customer.
  const [selectedCustomer, setSelectedCustomer] =
    useState<{
      administratorId: string;
      driverId: string;
    } | null>(null);

  const currentUserId = session?.user.id;

  const visibleProfile =
    profileResult &&
    profileResult.userId === currentUserId &&
    profileResult.attempt === profileAttempt
      ? profileResult
      : null;

  const isDriver =
    visibleProfile?.profile?.role === 'Driver';

  const isAdministrator =
    visibleProfile?.profile?.role ===
    'InsuranceAdministrator';

  const selectedCustomerId =
    selectedCustomer?.administratorId === currentUserId
      ? selectedCustomer?.driverId ?? null
      : null;

  // US07: Reload trip history.
  const [historyRetryKey, setHistoryRetryKey] =
    useState(0);

  // US08: Driving event analysis navigation.
  const [reviewTripId, setReviewTripId] =
    useState<string | null>(null);

  const [savedTripId, setSavedTripId] =
    useState<string | null>(null);

  const [selectedTrip, setSelectedTrip] =
    useState<TripHistoryItem | null>(null);

  const [history, setHistory] = useState<{
    driverId: string;
    trips: TripHistoryItem[];
    loading: boolean;
    error: string | null;
  } | null>(null);

  const [sampleResult, setSampleResult] = useState<{
    driverId: string;
    tripId: string;
    attempt: number;
    samples: DrivingSample[];
    loading: boolean;
    error: string | null;
  } | null>(null);

  const [sampleAttempt, setSampleAttempt] =
    useState(0);

  const [ready, setReady] =
    useState(false);

  const [showRegister, setShowRegister] =
    useState(false);

  const [tripService] = useState(
    () => new TripRecordingService(),
  );

  const [saveStatus, setSaveStatus] =
    useState<TripSaveStatus>('idle');

  const [pendingTrip, setPendingTrip] =
    useState<TripSaveRequest | null>(null);

  const [restoredUserId, setRestoredUserId] =
    useState<string | null>(null);

  const [tripStatus, setTripStatus] =
    useState<TripDisplayStatus>('idle');

  const [completedRecordingStatus, setCompletedRecordingStatus] =
    useState<SavedRecordingStatus>('stopped');

  const [isStartingTrip, setIsStartingTrip] =
    useState(false);

  const [elapsedMilliseconds, setElapsedMilliseconds] =
    useState(0);

  const [locationError, setLocationError] =
    useState<string | null>(null);

  const [locationDisabled, setLocationDisabled] =
    useState(false);

  // Keep a stable trip ID throughout recording and retries.
  const activeTripIdRef =
    useRef<string | null>(null);

  const activeTripDriverRef =
    useRef<string | null>(null);

  const checkpointWritesRef = useRef<Promise<void>>(
    Promise.resolve(),
  );

  const finishingTripRef = useRef(false);

  const signedInDriverRef =
    useRef<string | null>(null);

  // Reset the current recording interface on account changes.
  const resetTripInterface = useCallback(() => {
    setSelectedTrip(null);
    setSampleResult(null);
    setHistory(null);
    setReviewTripId(null);
    setSavedTripId(null);

    if (tripService.getStatus() === 'recording') {
      tripService.stopTrip();
    }

    if (tripService.getStatus() === 'stopped') {
      tripService.resetTrip();
    }

    activeTripIdRef.current = null;
    activeTripDriverRef.current = null;

    setTripStatus('idle');
    setSaveStatus('idle');
    setPendingTrip(null);
    setCompletedRecordingStatus('stopped');
    setElapsedMilliseconds(0);
    setLocationError(null);
    setLocationDisabled(false);
    setRestoredUserId(null);
  }, [tripService]);

  // Authentication handling.
  useEffect(() => {
    let active = true;
    let authEventReceived = false;

    const applySession = (
      newSession: Session | null,
    ) => {
      const newUserId =
        newSession?.user.id ?? null;

      if (signedInDriverRef.current !== newUserId) {
        if (signedInDriverRef.current !== null) {
          resetTripInterface();
        }

        setProfileResult(null);
        setSelectedCustomer(null);

        signedInDriverRef.current = newUserId;
      }

      setSession(newSession);
      setReady(true);
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active && !authEventReceived) {
          applySession(data.session);
        }
      })
      .catch(error => {
        if (active && !authEventReceived) {
          console.warn(
            'Unable to restore session:',
            error,
          );

          setReady(true);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        if (!active) {
          return;
        }

        authEventReceived = true;

        applySession(newSession);

        if (event === 'SIGNED_OUT') {
          setShowRegister(false);
          setSelectedCustomer(null);
        }
      },
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [resetTripInterface]);

  // US12: Retrieve and verify the authenticated user's role.
  useEffect(() => {
    if (!currentUserId) {
      setProfileResult(null);
      return;
    }

    let cancelled = false;

    const loadProfile = async () => {
      try {
        const profile = await getUserProfile();

        if (cancelled) {
          return;
        }

        if (profile.id !== currentUserId) {
          throw new Error(
            'Authenticated user changed.',
          );
        }

        setProfileResult({
          userId: currentUserId,
          attempt: profileAttempt,
          profile,
          error: null,
        });
      } catch (error) {
        if (!cancelled) {
          setProfileResult({
            userId: currentUserId,
            attempt: profileAttempt,
            profile: null,
            error:
              error instanceof Error
                ? error.message
                : 'Unable to verify user profile.',
          });
        }
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [currentUserId, profileAttempt]);

  // US07: Load only the signed-in driver's trips.
  useEffect(() => {
    const driverId = session?.user.id;

    if (!driverId || !isDriver) {
      setHistory(null);
      setSelectedTrip(null);
      return;
    }

    if (tripStatus !== 'idle') {
      return;
    }

    let cancelled = false;

    setHistory({
      driverId,
      trips: [],
      loading: true,
      error: null,
    });

    const loadHistory = async () => {
      try {
        const trips = await getTripHistory();

        if (cancelled) {
          return;
        }

        setHistory({
          driverId,
          trips,
          loading: false,
          error: null,
        });
      } catch (error) {
        if (!cancelled) {
          setHistory({
            driverId,
            trips: [],
            loading: false,
            error:
              error instanceof Error
                ? error.message
                : 'Unable to load trips.',
          });
        }
      }
    };

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [
    session?.user.id,
    isDriver,
    tripStatus,
    historyRetryKey,
  ]);

  // US07: Load GPS samples only for an owned trip.
  const selectedTripId = selectedTrip?.id;
  const currentDriverId = session?.user.id;

  const selectedTripOwned =
    isDriver &&
    !!selectedTripId &&
    history?.driverId === currentDriverId &&
    history?.trips.some(
      trip => trip.id === selectedTripId,
    ) === true;

  useEffect(() => {
    if (
      !isDriver ||
      !currentDriverId ||
      !selectedTripId ||
      !selectedTripOwned ||
      tripStatus !== 'idle'
    ) {
      setSampleResult(null);
      return;
    }

    let cancelled = false;

    const key = {
      driverId: currentDriverId,
      tripId: selectedTripId,
      attempt: sampleAttempt,
    };

    setSampleResult({
      ...key,
      samples: [],
      loading: true,
      error: null,
    });

    const loadSamples = async () => {
      try {
        const samples =
          await getTripSamples(selectedTripId);

        if (!cancelled) {
          setSampleResult({
            ...key,
            samples,
            loading: false,
            error: null,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setSampleResult({
            ...key,
            samples: [],
            loading: false,
            error:
              error instanceof Error
                ? error.message
                : 'Unable to load GPS samples.',
          });
        }
      }
    };

    loadSamples();

    return () => {
      cancelled = true;
    };
  }, [
    isDriver,
    currentDriverId,
    selectedTripId,
    selectedTripOwned,
    sampleAttempt,
    tripStatus,
  ]);

  const visibleSamples =
    sampleResult &&
    sampleResult.driverId === currentDriverId &&
    sampleResult.tripId === selectedTripId &&
    sampleResult.attempt === sampleAttempt
      ? sampleResult
      : null;

  // Recover pending or interrupted driver recordings.
  useEffect(() => {
    const driverId = session?.user.id;

    if (!driverId || !isDriver) {
      setRestoredUserId(null);
      return;
    }

    let cancelled = false;

    const restorePendingTrip = async () => {
      try {
        const storedTrip =
          await loadPendingTrip(driverId);

        if (cancelled) {
          return;
        }

        if (
          storedTrip &&
          tripService.getStatus() === 'idle'
        ) {
          setPendingTrip(storedTrip);

          setCompletedRecordingStatus(
            storedTrip.recordingStatus ?? 'stopped',
          );

          setElapsedMilliseconds(
            Math.max(
              0,
              storedTrip.endedAt -
                storedTrip.startedAt,
            ),
          );

          setTripStatus('stopped');
          setSaveStatus('failed');
        }

        setRestoredUserId(driverId);
      } catch (error) {
        if (!cancelled) {
          console.warn(
            'Unable to recover pending trip:',
            error,
          );

          Alert.alert(
            'Trip Recovery Failed',
            'Unable to recover your recording. ' +
              'Avoid starting another trip until this is resolved.',
          );
        }
      }
    };

    restorePendingTrip();

    return () => {
      cancelled = true;
    };
  }, [
    session?.user.id,
    isDriver,
    tripService,
  ]);

  // Save an ordered local snapshot during recording.
  const saveRecordingCheckpoint = useCallback(
    (driverId: string): Promise<void> => {
      const tripId = activeTripIdRef.current;
      const tripSession = tripService.getSession();

      if (
        !tripId ||
        !tripSession ||
        activeTripDriverRef.current !== driverId
      ) {
        return Promise.resolve();
      }

      const checkpoint: TripSaveRequest = {
        tripId,
        startedAt: tripSession.startedAt,
        endedAt:
          tripSession.endedAt ??
          Math.max(
            Date.now(),
            tripSession.startedAt,
          ),
        distanceKm: null,
        timeZone:
          Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone || 'UTC',
        samples: tripService.getSamples(),
        recordingStatus: 'incomplete',
      };

      const nextWrite = checkpointWritesRef.current
        .catch(() => undefined)
        .then(() =>
          storePendingTrip(driverId, checkpoint),
        );

      checkpointWritesRef.current = nextWrite;

      return nextWrite;
    },
    [tripService],
  );

  // Refresh the timer during recording.
  useEffect(() => {
    if (tripStatus !== 'recording') {
      return;
    }

    const interval = setInterval(() => {
      setElapsedMilliseconds(
        tripService.getElapsedTime(),
      );
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [tripStatus, tripService]);

  // Save recording progress locally every two seconds.
  useEffect(() => {
    const driverId = session?.user.id;

    if (
      !isDriver ||
      tripStatus !== 'recording' ||
      !driverId
    ) {
      return;
    }

    const interval = setInterval(() => {
      if (tripService.getStatus() !== 'recording') {
        return;
      }

      saveRecordingCheckpoint(driverId).catch(
        error => {
          console.warn(
            'Recording checkpoint failed:',
            error,
          );
        },
      );
    }, 2000);

    return () => {
      clearInterval(interval);
    };
  }, [
    isDriver,
    tripStatus,
    session?.user.id,
    tripService,
    saveRecordingCheckpoint,
  ]);

  // Monitor Android Location availability.
  useEffect(() => {
    if (tripStatus !== 'recording') {
      return;
    }

    let active = true;
    let checking = false;

    const checkLocation = async () => {
      if (
        !active ||
        checking ||
        AppState.currentState !== 'active'
      ) {
        return;
      }

      checking = true;

      try {
        const availability =
          await checkLocationAvailability();

        if (
          !active ||
          tripService.getStatus() !== 'recording'
        ) {
          return;
        }

        if (availability === 'disabled') {
          setLocationDisabled(true);
        } else if (availability === 'enabled') {
          setLocationDisabled(false);
        }
      } catch (error) {
        console.warn(
          'Location availability check failed:',
          error,
        );
      } finally {
        checking = false;
      }
    };

    checkLocation();

    const interval = setInterval(() => {
      checkLocation();
    }, 5000);

    const subscription = AppState.addEventListener(
      'change',
      nextState => {
        if (nextState === 'active') {
          checkLocation();
        }
      },
    );

    return () => {
      active = false;
      clearInterval(interval);
      subscription.remove();
    };
  }, [tripStatus, tripService]);

  // US06: Save a completed or interrupted trip.
  const finishAndSaveTrip = async (
    recordingStatus: SavedRecordingStatus,
  ) => {
    if (
      finishingTripRef.current ||
      tripService.getStatus() !== 'stopped'
    ) {
      return;
    }

    finishingTripRef.current = true;

    setElapsedMilliseconds(
      tripService.getElapsedTime(),
    );

    setTripStatus('stopped');

    setCompletedRecordingStatus(
      recordingStatus,
    );

    setSaveStatus('saving');

    const totalSaveStart = Date.now();

    console.log('[US06] Trip saving started');

    try {
      const driverId = activeTripDriverRef.current;
      const tripId = activeTripIdRef.current;
      const tripSession = tripService.getSession();

      if (
        !driverId ||
        !tripId ||
        !tripSession ||
        tripSession.endedAt === undefined
      ) {
        throw new Error(
          'Completed trip information is unavailable.',
        );
      }

      const trip: TripSaveRequest = {
        tripId,
        startedAt: tripSession.startedAt,
        endedAt: tripSession.endedAt,
        distanceKm: null,
        timeZone:
          Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone || 'UTC',
        samples: tripService.getSamples(),
        recordingStatus,
      };

      setPendingTrip(trip);

      // Wait for previous local checkpoints.
      let start = Date.now();

      await checkpointWritesRef.current.catch(
        error => {
          console.warn(
            'Previous checkpoint failed:',
            error,
          );
        },
      );

      console.log(
        '[US06] Backup wait:',
        Date.now() - start,
        'ms',
      );

      // Preserve the final recording locally.
      start = Date.now();

      await storePendingTrip(driverId, trip);

      console.log(
        '[US06] Local storage:',
        Date.now() - start,
        'ms',
      );

      if (signedInDriverRef.current !== driverId) {
        throw new Error(
          'Driver session changed during saving.',
        );
      }

      // Upload the trip to Supabase.
      start = Date.now();

      console.log(
        '[US06] Supabase upload started',
      );

      await saveRecordedTrip(trip);

      console.log(
        '[US06] Supabase upload:',
        Date.now() - start,
        'ms',
      );

      // Remove local backup only after confirmed save.
      try {
        await clearPendingTrip(
          driverId,
          trip.tripId,
        );
      } catch (error) {
        console.warn(
          'Unable to clear saved trip backup:',
          error,
        );
      }

      if (signedInDriverRef.current === driverId) {
        setSaveStatus('saved');
        setPendingTrip(null);
        setSavedTripId(trip.tripId);
      }
    } catch (error) {
      if (
        signedInDriverRef.current ===
        activeTripDriverRef.current
      ) {
        setSaveStatus('failed');
      }

      console.warn(
        '[US06] Trip save failed:',
        error,
      );
    } finally {
      console.log(
        '[US06] Total save time:',
        Date.now() - totalSaveStart,
        'ms',
      );

      finishingTripRef.current = false;
    }
  };

  // Handle GPS errors and interrupted recordings.
  const handleGpsError = (
    error: LocationTrackingError,
  ) => {
    setLocationError(error.message);

    if (tripService.getStatus() === 'stopped') {
      finishAndSaveTrip('incomplete');
    }
  };

  // US05: Start a new driver trip.
  const handleStartTrip = async () => {
    const driverId = session?.user.id;

    if (
      !isDriver ||
      !driverId ||
      restoredUserId !== driverId ||
      isStartingTrip ||
      tripService.getStatus() !== 'idle'
    ) {
      return;
    }

    setIsStartingTrip(true);
    setLocationError(null);
    setLocationDisabled(false);

    try {
      const availability =
        await checkLocationAvailability();

      if (availability === 'disabled') {
        Alert.alert(
          'Location Disabled',
          'Turn on Android Location before starting a trip.',
        );

        return;
      }

      // Never overwrite an unsaved recording.
      const existingTrip =
        await loadPendingTrip(driverId);

      if (existingTrip) {
        Alert.alert(
          'Unsaved Trip',
          'Please save your previous recording first.',
        );

        setPendingTrip(existingTrip);

        setCompletedRecordingStatus(
          existingTrip.recordingStatus ?? 'stopped',
        );

        setElapsedMilliseconds(
          Math.max(
            0,
            existingTrip.endedAt -
              existingTrip.startedAt,
          ),
        );

        setTripStatus('stopped');
        setSaveStatus('failed');

        return;
      }

      if (signedInDriverRef.current !== driverId) {
        return;
      }

      activeTripIdRef.current = uuidv4();
      activeTripDriverRef.current = driverId;

      try {
        await tripService.startTrip(
          handleGpsError,
        );
      } catch (error) {
        activeTripIdRef.current = null;
        activeTripDriverRef.current = null;
        throw error;
      }

      if (tripService.getStatus() !== 'recording') {
        return;
      }

      // Create the initial local backup.
      try {
        await saveRecordingCheckpoint(driverId);
      } catch {
        if (tripService.getStatus() === 'recording') {
          tripService.stopTrip();
        }

        tripService.resetTrip();

        activeTripIdRef.current = null;
        activeTripDriverRef.current = null;

        throw new Error(
          'Unable to save a recording backup on this device.',
        );
      }

      if (tripService.getStatus() !== 'recording') {
        return;
      }

      setCompletedRecordingStatus('stopped');

      setElapsedMilliseconds(
        tripService.getElapsedTime(),
      );

      setTripStatus('recording');
    } catch (error) {
      console.warn(
        'Unable to start trip:',
        error,
      );

      Alert.alert(
        'Unable to Start Trip',
        error instanceof Error
          ? error.message
          : 'Unable to start recording.',
      );
    } finally {
      setIsStartingTrip(false);
    }
  };

  // Stop recording and save automatically.
  const handleStopTrip = () => {
    if (tripService.getStatus() !== 'recording') {
      return;
    }

    tripService.stopTrip();

    finishAndSaveTrip('stopped');
  };

  // Retry using the original trip UUID.
  const handleRetrySave = async () => {
    if (saveStatus !== 'failed' || !pendingTrip) {
      return;
    }

    const driverId = session?.user.id;

    if (
      !isDriver ||
      !driverId ||
      restoredUserId !== driverId
    ) {
      return;
    }

    setSaveStatus('saving');

    const retryStart = Date.now();

    console.log('[US06] Retry started');

    try {
      let start = Date.now();

      await storePendingTrip(
        driverId,
        pendingTrip,
      );

      console.log(
        '[US06] Retry local storage:',
        Date.now() - start,
        'ms',
      );

      if (signedInDriverRef.current !== driverId) {
        throw new Error(
          'Driver session changed during saving.',
        );
      }

      start = Date.now();

      await saveRecordedTrip(pendingTrip);

      console.log(
        '[US06] Retry Supabase upload:',
        Date.now() - start,
        'ms',
      );

      try {
        await clearPendingTrip(
          driverId,
          pendingTrip.tripId,
        );
      } catch (error) {
        console.warn(
          'Unable to clear saved trip backup:',
          error,
        );
      }

      if (signedInDriverRef.current === driverId) {
        setSaveStatus('saved');
        setPendingTrip(null);
        setSavedTripId(pendingTrip.tripId);
      }
    } catch (error) {
      if (signedInDriverRef.current === driverId) {
        setSaveStatus('failed');
      }

      console.warn(
        '[US06] Trip retry failed:',
        error,
      );
    } finally {
      console.log(
        '[US06] Total retry time:',
        Date.now() - retryStart,
        'ms',
      );
    }
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />

      <SafeAreaView
        style={styles.container}
        edges={['top', 'bottom', 'left', 'right']}
      >
        {!ready ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator
              size="large"
              color="#14233D"
            />
          </View>
        ) : session ? (
          !visibleProfile ? (
            <View
              style={styles.loadingContainer}
              testID="profile-loading"
            >
              <ActivityIndicator
                size="large"
                color="#14233D"
              />

              <Text style={styles.loadingText}>
                Loading your profile...
              </Text>
            </View>
          ) : visibleProfile.error ? (
            <View
              style={styles.loadingContainer}
              testID="profile-error"
            >
              <Text style={styles.errorTitle}>
                Unable to Load Profile
              </Text>

              <Text style={styles.errorText}>
                {visibleProfile.error}
              </Text>

              <Pressable
                style={styles.reviewButton}
                accessibilityRole="button"
                testID="retry-profile"
                onPress={() => {
                  setSelectedCustomer(null);
                  setProfileAttempt(
                    value => value + 1,
                  );
                }}
              >
                <Text style={styles.reviewButtonText}>
                  Try Again
                </Text>
              </Pressable>

              <LogoutButton supabase={supabase} />
            </View>
          ) : isAdministrator ? (
            selectedCustomerId ? (
              <InsurerCustomerDetailsScreen
                key={`${session.user.id}-${selectedCustomerId}`}
                driverId={selectedCustomerId}
                onBack={() =>
                  setSelectedCustomer(null)
                }
              />
            ) : (
              <ConsentingCustomersScreen
                key={session.user.id}
                onSelectCustomer={driverId => {
                  setSelectedCustomer({
                    administratorId: session.user.id,
                    driverId,
                  });
                }}
                logoutControl={
                  <LogoutButton
                    supabase={supabase}
                    compact
                  />
                }
              />
            )
          ) : !isDriver ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.errorTitle}>
                Unsupported User Role
              </Text>

              <LogoutButton supabase={supabase} />
            </View>
          ) : restoredUserId !== session.user.id ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator
                size="large"
                color="#14233D"
              />

              <Text style={styles.loadingText}>
                Restoring your trips...
              </Text>
            </View>
          ) : reviewTripId ? (
            <TripEventsScreen
              tripId={reviewTripId}
              backLabel={
                selectedTrip?.id === reviewTripId &&
                selectedTripOwned
                  ? 'Back to trip details'
                  : 'Back to dashboard'
              }
              onClose={() => {
                setReviewTripId(null);

                if (
                  tripStatus === 'stopped' &&
                  saveStatus === 'saved'
                ) {
                  resetTripInterface();

                  setRestoredUserId(session.user.id);

                  setHistoryRetryKey(
                    value => value + 1,
                  );
                }
              }}
            />
          ) : tripStatus !== 'idle' ? (
            <>
              <ActiveTripScreen
                elapsedMilliseconds={
                  elapsedMilliseconds
                }
                status={tripStatus}
                onStopTrip={handleStopTrip}
                onRetrySave={handleRetrySave}
                saveStatus={saveStatus}
                recordingStatus={
                  completedRecordingStatus
                }
                errorMessage={
                  locationDisabled
                    ? LOCATION_DISABLED_MESSAGE
                    : locationError
                }
              />

              {tripStatus === 'stopped' &&
                saveStatus === 'saved' &&
                savedTripId && (
                  <Pressable
                    style={styles.reviewButton}
                    accessibilityRole="button"
                    testID="review-saved-trip-events"
                    onPress={() =>
                      setReviewTripId(savedTripId)
                    }
                  >
                    <Text
                      style={styles.reviewButtonText}
                    >
                      Review Driving Events
                    </Text>
                  </Pressable>
                )}

              {tripStatus === 'stopped' &&
                saveStatus === 'saved' && (
                  <Pressable
                    style={styles.switchButton}
                    accessibilityRole="button"
                    testID="return-to-dashboard"
                    onPress={() => {
                      resetTripInterface();

                      setRestoredUserId(
                        session.user.id,
                      );
                    }}
                  >
                    <Text style={styles.switchText}>
                      Return to Dashboard
                    </Text>
                  </Pressable>
                )}
            </>
          ) : selectedTrip && selectedTripOwned ? (
            <>
              <TripDetailsScreen
                trip={selectedTrip}
                samples={
                  visibleSamples?.samples ?? []
                }
                isLoadingSamples={
                  visibleSamples?.loading ?? true
                }
                samplesError={
                  visibleSamples?.error ?? null
                }
                onRetrySamples={() =>
                  setSampleAttempt(
                    value => value + 1,
                  )
                }
                onBack={() => {
                  setSampleResult(null);
                  setSelectedTrip(null);
                }}
              />

              <Pressable
                style={styles.reviewButton}
                accessibilityRole="button"
                testID="review-history-trip-events"
                onPress={() =>
                  setReviewTripId(selectedTrip.id)
                }
              >
                <Text style={styles.reviewButtonText}>
                  Review Driving Events
                </Text>
              </Pressable>
            </>
          ) : (
              <DriverDashboard
                key={session.user.id}
                driverName={
                  typeof session.user.user_metadata?.full_name ===
                  'string'
                    ? session.user.user_metadata.full_name
                    : null
                }
                onStartTrip={handleStartTrip}
                isStartingTrip={isStartingTrip}
                trips={
                  history?.driverId === session.user.id
                    ? history.trips
                    : []
                }
                isLoadingTrips={
                  !history ||
                  history.driverId !== session.user.id ||
                  history.loading
                }
                tripHistoryError={
                  history?.driverId === session.user.id
                    ? history.error
                    : null
                }
                onSelectTrip={setSelectedTrip}
                onRetryTrips={() =>
                  setHistoryRetryKey(
                    value => value + 1,
                  )
                }
              />
          )
        ) : (
          <>
            {showRegister ? (
              <RegisterScreen
                onRegistered={() =>
                  setShowRegister(false)
                }
              />
            ) : (
              <LoginScreen />
            )}

            <Pressable
              style={styles.switchButton}
              onPress={() =>
                setShowRegister(!showRegister)
              }
              accessibilityRole="button"
            >
              <Text style={styles.switchText}>
                {showRegister
                  ? 'Already have an account? Log In'
                  : "Don't have an account? Register"}
              </Text>
            </Pressable>
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  loadingText: {
    color: '#667085',
    fontSize: 15,
    marginTop: 16,
    textAlign: 'center',
  },

  errorTitle: {
    color: '#14233D',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },

  errorText: {
    color: '#B3261E',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },

  reviewButton: {
    backgroundColor: '#FF6B20',
    borderRadius: 12,
    marginHorizontal: 20,
    marginVertical: 12,
    padding: 14,
    alignItems: 'center',
  },

  reviewButtonText: {
    color: '#14233D',
    fontSize: 15,
    fontWeight: '700',
  },

  switchButton: {
    backgroundColor: '#F5F7FA',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 28,
    alignItems: 'center',
  },

  switchText: {
    color: '#14233D',
    fontSize: 15,
    fontWeight: '700',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E7EC',
    borderRadius: 14,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 12,
    textAlign: 'center',
    width: '100%',
  },
});

export default App;