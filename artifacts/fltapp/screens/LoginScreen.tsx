import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useBranding, useThemeColors, useThemedStyles } from '../context/BrandingContext';
import { ThemedText } from '../components/ThemedText';
import { Colors, Spacing, FontSize, BorderRadius, Shadows } from '../constants/theme';
import { apiRequest, getApiUrl } from '../lib/query-client';
import { getCredentials } from '../lib/secure-session';

const FALLBACK_LOGO = require('../assets/traivo-mark.png');

export function LoginScreen() {
  const styles = useThemedStyles(createLoginStyles);
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const { branding } = useBranding();
  const themeColors = useThemeColors();
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [focusedField, setFocusedField] = useState<'email' | 'pin' | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [rateLimited, setRateLimited] = useState(false);
  const [rateLimitSecondsLeft, setRateLimitSecondsLeft] = useState(0);
  const rateLimitTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [backendDown, setBackendDown] = useState(false);
  const [diag, setDiag] = useState('');

  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricTriggering, setBiometricTriggering] = useState(false);

  function startRateLimitCooldown(seconds = 60) {
    setRateLimited(true);
    setRateLimitSecondsLeft(seconds);
    if (rateLimitTimerRef.current) clearInterval(rateLimitTimerRef.current);
    rateLimitTimerRef.current = setInterval(() => {
      setRateLimitSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(rateLimitTimerRef.current!);
          rateLimitTimerRef.current = null;
          setRateLimited(false);
          setError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  useEffect(() => {
    let cancelled = false;
    setDiag('probar: ' + getApiUrl());
    apiRequest('GET', '/api/health')
      .then(() => {
        if (!cancelled) setDiag('OK @ ' + getApiUrl());
      })
      .catch((e: any) => {
        if (!cancelled) {
          setBackendDown(true);
          setDiag('FEL @ ' + getApiUrl() + '\n' + (e?.message ?? String(e)));
        }
      });

    if (Platform.OS !== 'web') {
      (async () => {
        try {
          const LocalAuthentication = await import('expo-local-authentication');
          const hasHardware = await LocalAuthentication.hasHardwareAsync();
          const isEnrolled = await LocalAuthentication.isEnrolledAsync();
          if (!hasHardware || !isEnrolled) return;
          const { email: savedEmail, pin: savedPin } = await getCredentials();
          // Only offer biometric quick-login when this device already has saved
          // credentials from a previous login.
          if (!savedPin || !savedEmail || cancelled) return;
          setBiometricAvailable(true);
          setBiometricTriggering(true);
          const result = await LocalAuthentication.authenticateAsync({
            promptMessage: 'Logga in med biometri',
            cancelLabel: 'Avbryt',
            fallbackLabel: 'Använd PIN',
          });
          if (cancelled) return;
          if (result.success) {
            try {
              await login('', '', savedPin, savedEmail);
            } catch {
              setBiometricTriggering(false);
            }
          } else {
            setBiometricTriggering(false);
          }
        } catch {
          setBiometricTriggering(false);
        }
      })();
    }

    return () => {
      cancelled = true;
      if (rateLimitTimerRef.current) clearInterval(rateLimitTimerRef.current);
    };
  }, []);

  async function triggerBiometricLogin() {
    if (Platform.OS === 'web') return;
    setBiometricTriggering(true);
    try {
      const LocalAuthentication = await import('expo-local-authentication');
      const { email: savedEmail, pin: savedPin } = await getCredentials();
      if (!savedPin || !savedEmail) {
        setBiometricTriggering(false);
        setError('Ingen sparad inloggning. Logga in med e-post och PIN-kod.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Logga in med biometri',
        cancelLabel: 'Avbryt',
        fallbackLabel: 'Använd PIN',
      });
      if (result.success) {
        await login('', '', savedPin, savedEmail);
      } else {
        setBiometricTriggering(false);
      }
    } catch {
      setBiometricTriggering(false);
      setError('Biometrisk inloggning misslyckades.');
    }
  }

  async function handleLogin() {
    if (!email.trim()) {
      setError('Ange din e-postadress');
      return;
    }
    if (!pin.trim() || pin.length < 4) {
      setError('Ange en giltig PIN-kod (4-6 siffror)');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      // login() persists the session + credentials on this device, so a single
      // login keeps the device trusted (entry afterwards is gated by AppLock).
      await login('', '', pin.trim(), email.trim());
    } catch (e: any) {
      if (e?.status === 429) {
        setError(e.message || 'För många inloggningsförsök. Försök igen om 15 minuter.');
        startRateLimitCooldown(60);
      } else {
        setError(e?.message && !e.message.includes('fetch') ? e.message : 'Inloggningen misslyckades. Kontrollera uppgifterna och försök igen.');
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <LinearGradient
      colors={[themeColors.primaryDark, themeColors.primary, themeColors.primaryLight]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gradient}
    >
      <View style={[styles.decorBlob, styles.decorBlobTop, { backgroundColor: themeColors.secondary }]} />
      <View style={[styles.decorBlob, styles.decorBlobBottom, { backgroundColor: themeColors.accent }]} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.lg },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        {backendDown ? (
          <View style={styles.backendDownBanner} testID="banner-backend-down">
            <Feather name="wifi-off" size={16} color="#fff" />
            <ThemedText variant="caption" color="#fff" style={{ flex: 1 }}>
              Servern är otillgänglig — kontrollera din anslutning och försök igen.
            </ThemedText>
          </View>
        ) : null}

        {diag ? (
          <View style={styles.backendDownBanner}>
            <ThemedText variant="caption" color="#fff" style={{ flex: 1 }} selectable>
              {diag}
            </ThemedText>
          </View>
        ) : null}

        <View style={styles.header}>
          <View style={styles.logoWrap}>
            <View style={[styles.logoGlow, { backgroundColor: themeColors.accentLight }]} />
            <Image
              source={branding.logoUrl ? { uri: branding.logoUrl } : FALLBACK_LOGO}
              style={styles.logoImage}
              resizeMode="contain"
              defaultSource={FALLBACK_LOGO}
            />
          </View>
          <ThemedText variant="heading" color="#ffffff" style={styles.brandName}>
            {branding.companyName}
          </ThemedText>
          <ThemedText variant="label" color="rgba(255,255,255,0.7)" style={styles.brandLine}>
            Field Service
          </ThemedText>
        </View>

        <View style={styles.card}>
          <ThemedText variant="heading" color={Colors.text} style={styles.cardTitle}>
            Välkommen tillbaka
          </ThemedText>
          <ThemedText variant="body" color={Colors.textSecondary} style={styles.cardSubtitle}>
            Logga in med e-post och PIN-kod
          </ThemedText>

          <View style={styles.emailPinSection}>
            <View style={[styles.inputContainer, focusedField === 'email' ? styles.inputContainerFocused : null]}>
              <Feather
                name="mail"
                size={20}
                color={focusedField === 'email' ? themeColors.secondary : Colors.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="E-postadress"
                placeholderTextColor={Colors.textMuted}
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                testID="input-email"
              />
            </View>
            <View style={[styles.inputContainer, focusedField === 'pin' ? styles.inputContainerFocused : null]}>
              <Feather
                name="lock"
                size={20}
                color={focusedField === 'pin' ? themeColors.secondary : Colors.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, styles.pinInput]}
                placeholder="PIN-kod"
                placeholderTextColor={Colors.textMuted}
                value={pin}
                onChangeText={(text) => setPin(text.replace(/[^0-9]/g, '').slice(0, 6))}
                onFocus={() => setFocusedField('pin')}
                onBlur={() => setFocusedField(null)}
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry
                textAlign="center"
                testID="input-email-pin"
              />
            </View>
          </View>

          {error ? (
            <View style={[styles.errorContainer, rateLimited ? styles.rateLimitContainer : styles.errorContainerDefault]}>
              <Feather
                name={rateLimited ? 'lock' : 'alert-circle'}
                size={16}
                color={rateLimited ? Colors.warning : Colors.danger}
              />
              <ThemedText variant="caption" color={rateLimited ? Colors.warning : Colors.danger} style={{ flex: 1 }}>
                {error}
                {rateLimited && rateLimitSecondsLeft > 0 ? ` (${rateLimitSecondsLeft}s)` : ''}
              </ThemedText>
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.loginButton,
              (isLoading || rateLimited) ? styles.loginButtonDisabled : null,
              pressed && !(isLoading || rateLimited) ? styles.loginButtonPressed : null,
            ]}
            onPress={handleLogin}
            disabled={isLoading || rateLimited}
            testID="button-login"
          >
            <LinearGradient
              colors={rateLimited
                ? [Colors.textMuted, Colors.textMuted]
                : [themeColors.secondaryLight, themeColors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.loginButtonGradient}
            >
              {isLoading ? (
                <ActivityIndicator color={Colors.textInverse} />
              ) : rateLimited ? (
                <>
                  <Feather name="clock" size={20} color="rgba(255,255,255,0.85)" />
                  <ThemedText variant="subheading" color="rgba(255,255,255,0.85)" style={styles.loginButtonLabel}>
                    Vänta {rateLimitSecondsLeft}s
                  </ThemedText>
                </>
              ) : (
                <>
                  <ThemedText
                    variant="subheading"
                    color={Colors.textInverse}
                    style={styles.loginButtonLabel}
                  >
                    Logga in
                  </ThemedText>
                  <Feather name="arrow-right" size={20} color={Colors.textInverse} />
                </>
              )}
            </LinearGradient>
          </Pressable>

          {biometricAvailable && !biometricTriggering ? (
            <Pressable
              style={styles.biometricButton}
              onPress={triggerBiometricLogin}
              testID="button-biometric"
            >
              <Feather name="cpu" size={20} color={themeColors.secondary} />
              <ThemedText variant="body" color={Colors.textSecondary}>
                Logga in med Face ID / fingeravtryck
              </ThemedText>
            </Pressable>
          ) : biometricTriggering ? (
            <View style={styles.biometricButton}>
              <ActivityIndicator size="small" color={themeColors.secondary} />
              <ThemedText variant="body" color={Colors.textSecondary}>
                Väntar på biometri...
              </ThemedText>
            </View>
          ) : null}
        </View>

        <ThemedText
          variant="caption"
          color="rgba(255,255,255,0.5)"
          style={styles.version}
        >
          {branding.companyName} GO v2.0
        </ThemedText>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

// Themed style factory: see useThemedStyles in BrandingContext.
const createLoginStyles = () => StyleSheet.create({
  backendDownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(220,38,38,0.92)',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  gradient: {
    flex: 1,
  },
  decorBlob: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: BorderRadius.round,
    opacity: 0.18,
    pointerEvents: 'none',
  },
  decorBlobTop: {
    top: -140,
    right: -120,
  },
  decorBlobBottom: {
    bottom: -160,
    left: -130,
    opacity: 0.14,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  logoGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: BorderRadius.round,
    opacity: 0.16,
  },
  logoImage: {
    width: 116,
    height: 98,
  },
  brandName: {
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  brandLine: {
    textAlign: 'center',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    gap: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.lg,
  },
  cardTitle: {
    textAlign: 'center',
  },
  cardSubtitle: {
    textAlign: 'center',
    marginTop: -Spacing.sm,
  },
  emailPinSection: {
    gap: Spacing.md,
  },
  pinInput: {
    fontSize: FontSize.xl,
    letterSpacing: 8,
    fontFamily: 'Inter_600SemiBold',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
    paddingHorizontal: Spacing.lg,
    height: 56,
  },
  inputContainerFocused: {
    borderColor: Colors.secondary,
    backgroundColor: Colors.surface,
  },
  inputIcon: {
    marginRight: Spacing.md,
  },
  input: {
    flex: 1,
    fontSize: FontSize.lg,
    fontFamily: 'Inter_400Regular',
    color: Colors.text,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  errorContainerDefault: {
    backgroundColor: 'rgba(192,57,43,0.10)',
  },
  rateLimitContainer: {
    backgroundColor: 'rgba(230,168,23,0.14)',
  },
  loginButton: {
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.xs,
    ...Shadows.md,
  },
  loginButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
    height: 56,
    gap: Spacing.sm,
  },
  loginButtonLabel: {
    fontSize: FontSize.lg,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  version: {
    textAlign: 'center',
    marginTop: Spacing.xl,
  },
  biometricButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
  },
});
