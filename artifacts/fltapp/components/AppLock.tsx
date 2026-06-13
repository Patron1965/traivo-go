import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Image,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useBranding, useThemeColors, useThemedStyles } from '../context/BrandingContext';
import { ThemedText } from './ThemedText';
import { Colors, Spacing, FontSize, BorderRadius } from '../constants/theme';
import { getCredentials } from '../lib/secure-session';

const FALLBACK_LOGO = require('../assets/traivo-logo.png');

/**
 * Full-screen unlock gate for the trusted-device model. Rendered on top of the
 * whole app whenever there is a restored/active session that is currently
 * locked (cold start, or resume after the app was backgrounded a while).
 *
 * Unlock paths:
 *  - Biometric (Face ID / fingerprint) — auto-triggered on native when the
 *    device has biometrics enrolled.
 *  - PIN fallback — always available; the entered PIN is compared against the
 *    PIN saved on this device at login. This is what protects an unlocked phone
 *    with no biometrics (e.g. web) from unauthorized access.
 *
 * "Logga ut den här enheten" is the escape hatch: it revokes the device
 * (clears session + saved credentials) and returns to the login screen.
 */
export function AppLock() {
  const { user, isLocked, isObscured, unlock, logout } = useAuth();
  const { branding } = useBranding();
  const themeColors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();

  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricInFlight, setBiometricInFlight] = useState(false);
  const autoTriggeredRef = useRef(false);

  // Full unlock gate (cold start / re-lock after >5 min in background).
  const showLock = !!user && isLocked;
  // Lightweight privacy cover whenever the app is merely backgrounded/inactive
  // but not (yet) locked — hides content from the app-switcher snapshot.
  const showCover = !!user && isObscured && !isLocked;

  const runBiometric = useCallback(async () => {
    if (Platform.OS === 'web') return;
    try {
      const LocalAuthentication = await import('expo-local-authentication');
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) return;
      setBiometricInFlight(true);
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Lås upp appen',
        cancelLabel: 'Använd PIN',
        fallbackLabel: 'Använd PIN',
      });
      setBiometricInFlight(false);
      if (result.success) {
        setPin('');
        setError('');
        unlock();
      }
    } catch {
      setBiometricInFlight(false);
    }
  }, [unlock]);

  // When the lock appears: detect biometric capability and auto-trigger it once.
  // When it disappears (unlocked / logged out): reset local state.
  useEffect(() => {
    let cancelled = false;
    if (!showLock) {
      autoTriggeredRef.current = false;
      setPin('');
      setError('');
      setBiometricInFlight(false);
      return;
    }
    if (Platform.OS === 'web') {
      setBiometricSupported(false);
      return;
    }
    (async () => {
      try {
        const LocalAuthentication = await import('expo-local-authentication');
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        if (cancelled) return;
        const supported = hasHardware && isEnrolled;
        setBiometricSupported(supported);
        if (supported && !autoTriggeredRef.current) {
          autoTriggeredRef.current = true;
          runBiometric();
        }
      } catch {
        if (!cancelled) setBiometricSupported(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showLock, runBiometric]);

  const submitPin = useCallback(async () => {
    if (checking) return;
    if (!pin.trim() || pin.length < 4) {
      setError('Ange din PIN-kod');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const { pin: savedPin } = await getCredentials();
      if (savedPin && pin.trim() === savedPin) {
        setPin('');
        unlock();
      } else if (!savedPin) {
        // Legacy/migrated session with no PIN stored on this device. PIN unlock
        // can't work here — guide the user to biometrics or to re-login.
        setPin('');
        setError(
          biometricSupported
            ? 'Ingen PIN sparad på den här enheten. Lås upp med biometri.'
            : 'Ingen PIN sparad på den här enheten. Logga ut och logga in igen.',
        );
      } else {
        setPin('');
        setError('Fel PIN-kod. Försök igen.');
      }
    } finally {
      setChecking(false);
    }
  }, [pin, checking, unlock, biometricSupported]);

  if (!showLock && !showCover) return null;

  // Cover-only mode: the app is just backgrounded/inactive (not locked). Show a
  // minimal branded screen so no authenticated content leaks into the app
  // switcher. No unlock UI — it disappears as soon as the app returns within the
  // grace window, or upgrades to the full lock once the threshold is exceeded.
  if (showCover) {
    return (
      <LinearGradient
        colors={[themeColors.primaryDark, themeColors.primary, themeColors.primaryLight]}
        style={StyleSheet.absoluteFill}
      >
        <View style={[styles.container, styles.coverContainer]}>
          <Image
            source={branding.logoUrl ? { uri: branding.logoUrl } : FALLBACK_LOGO}
            style={styles.logo}
            resizeMode="contain"
            defaultSource={FALLBACK_LOGO}
          />
          <View style={styles.lockBadge}>
            <Feather name="lock" size={28} color="#fff" />
          </View>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={[themeColors.primaryDark, themeColors.primary, themeColors.primaryLight]}
      style={StyleSheet.absoluteFill}
    >
      <KeyboardAvoidingView
        style={[
          styles.container,
          { paddingTop: insets.top + Spacing.xxxl, paddingBottom: insets.bottom + Spacing.xl },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Image
            source={branding.logoUrl ? { uri: branding.logoUrl } : FALLBACK_LOGO}
            style={styles.logo}
            resizeMode="contain"
            defaultSource={FALLBACK_LOGO}
          />
          <View style={styles.lockBadge}>
            <Feather name="lock" size={28} color="#fff" />
          </View>
          <ThemedText variant="subheading" color="#fff" style={styles.title}>
            Appen är låst
          </ThemedText>
          <ThemedText variant="body" color="rgba(255,255,255,0.75)" style={styles.subtitle}>
            {user?.name ? `Inloggad som ${user.name}` : 'Lås upp för att fortsätta'}
          </ThemedText>
        </View>

        <View style={styles.form}>
          <View style={styles.inputContainer}>
            <Feather name="hash" size={20} color={Colors.textMuted} style={styles.inputIcon} />
            <TextInput
              style={styles.pinInput}
              placeholder="PIN-kod"
              placeholderTextColor={Colors.textMuted}
              value={pin}
              onChangeText={(t) => {
                setPin(t.replace(/[^0-9]/g, '').slice(0, 6));
                if (error) setError('');
              }}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
              textAlign="center"
              returnKeyType="go"
              onSubmitEditing={submitPin}
              autoFocus={!biometricSupported}
              testID="input-unlock-pin"
            />
          </View>

          {error ? (
            <View style={styles.errorRow}>
              <Feather name="alert-circle" size={16} color="#fff" />
              <ThemedText variant="caption" color="#fff" style={{ flex: 1 }}>
                {error}
              </ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.unlockButton,
              { backgroundColor: themeColors.secondary },
              checking ? styles.disabled : null,
            ]}
            onPress={submitPin}
            disabled={checking}
            testID="button-unlock-pin"
          >
            {checking ? (
              <ActivityIndicator color={Colors.textInverse} />
            ) : (
              <>
                <ThemedText variant="subheading" color={Colors.textInverse} style={{ fontSize: FontSize.lg }}>
                  Lås upp
                </ThemedText>
                <Feather name="arrow-right" size={20} color={Colors.textInverse} />
              </>
            )}
          </Pressable>

          {biometricSupported ? (
            <Pressable
              style={styles.biometricButton}
              onPress={runBiometric}
              disabled={biometricInFlight}
              testID="button-unlock-biometric"
            >
              {biometricInFlight ? (
                <ActivityIndicator size="small" color="rgba(255,255,255,0.85)" />
              ) : (
                <Feather name="unlock" size={20} color="rgba(255,255,255,0.85)" />
              )}
              <ThemedText variant="body" color="rgba(255,255,255,0.85)">
                Lås upp med Face ID / fingeravtryck
              </ThemedText>
            </Pressable>
          ) : null}
        </View>

        <Pressable style={styles.logoutLink} onPress={logout} testID="button-applock-logout">
          <Feather name="log-out" size={16} color="rgba(255,255,255,0.6)" />
          <ThemedText variant="caption" color="rgba(255,255,255,0.6)">
            Logga ut den här enheten
          </ThemedText>
        </Pressable>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

// Themed style factory: see useThemedStyles in BrandingContext.
const createStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  coverContainer: {
    alignItems: 'center',
    gap: Spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
  },
  logo: {
    width: 180,
    height: 50,
    marginBottom: Spacing.xl,
  },
  lockBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  form: {
    gap: Spacing.lg,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.lg,
    height: 56,
  },
  inputIcon: {
    marginRight: Spacing.md,
  },
  pinInput: {
    flex: 1,
    fontSize: FontSize.xxl,
    letterSpacing: 12,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.text,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: 'rgba(220,38,38,0.85)',
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  unlockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
    height: 56,
    gap: Spacing.sm,
  },
  disabled: {
    opacity: 0.7,
  },
  biometricButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  logoutLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    marginTop: Spacing.xxl,
  },
});
