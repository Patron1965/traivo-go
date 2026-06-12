import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useBranding, useThemeColors, useThemedStyles } from '../context/BrandingContext';
import { ThemedText } from '../components/ThemedText';
import { Colors, Spacing, FontSize, BorderRadius } from '../constants/theme';
import { apiRequest } from '../lib/query-client';

const FALLBACK_LOGO = require('../assets/traivo-logo.png');

export function LoginScreen() {
  const styles = useThemedStyles(createLoginStyles);
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const { branding } = useBranding();
  const themeColors = useThemeColors();
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [rateLimited, setRateLimited] = useState(false);
  const [rateLimitSecondsLeft, setRateLimitSecondsLeft] = useState(0);
  const rateLimitTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [backendDown, setBackendDown] = useState(false);

  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricTriggering, setBiometricTriggering] = useState(false);
  const [showBiometricPrompt, setShowBiometricPrompt] = useState(false);
  const pendingPinRef = useRef<string>('');
  const pendingEmailRef = useRef<string>('');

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
    apiRequest('GET', '/api/health').catch(() => {
      if (!cancelled) setBackendDown(true);
    });

    if (Platform.OS !== 'web') {
      (async () => {
        try {
          const LocalAuthentication = await import('expo-local-authentication');
          const SecureStore = await import('expo-secure-store');
          const hasHardware = await LocalAuthentication.hasHardwareAsync();
          const isEnrolled = await LocalAuthentication.isEnrolledAsync();
          if (!hasHardware || !isEnrolled) return;
          setBiometricAvailable(true);
          const savedPin = await SecureStore.getItemAsync('saved_pin');
          const savedEmail = await SecureStore.getItemAsync('saved_email');
          if (!savedPin || !savedEmail || cancelled) return;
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
      const SecureStore = await import('expo-secure-store');
      const savedPin = await SecureStore.getItemAsync('saved_pin');
      const savedEmail = await SecureStore.getItemAsync('saved_email');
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

  async function confirmEnableBiometric() {
    setShowBiometricPrompt(false);
    setIsLoading(true);
    try {
      await login('', '', pendingPinRef.current, pendingEmailRef.current);
      const SecureStore = await import('expo-secure-store');
      await SecureStore.setItemAsync('saved_pin', pendingPinRef.current);
      await SecureStore.setItemAsync('saved_email', pendingEmailRef.current);
    } catch (e: any) {
      setError(e?.message || 'Inloggningen misslyckades. Kontrollera uppgifterna och försök igen.');
      setIsLoading(false);
    }
  }

  async function declineBiometric() {
    setShowBiometricPrompt(false);
    setIsLoading(true);
    try {
      await login('', '', pendingPinRef.current, pendingEmailRef.current);
    } catch (e: any) {
      setError(e?.message || 'Inloggningen misslyckades.');
    } finally {
      setIsLoading(false);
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
      if (biometricAvailable && Platform.OS !== 'web') {
        const SecureStore = await import('expo-secure-store');
        const savedPin = await SecureStore.getItemAsync('saved_pin');
        const savedEmail = await SecureStore.getItemAsync('saved_email');
        const biometricEnabled = !!(savedPin || savedEmail);
        if (!biometricEnabled) {
          pendingPinRef.current = pin.trim();
          pendingEmailRef.current = email.trim();
          setIsLoading(false);
          setShowBiometricPrompt(true);
          return;
        }
        await login('', '', pin.trim(), email.trim());
        await SecureStore.setItemAsync('saved_pin', pin.trim());
        await SecureStore.setItemAsync('saved_email', email.trim());
        return;
      }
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
      style={styles.gradient}
    >
      <KeyboardAvoidingView
        style={[styles.container, { paddingTop: insets.top + Spacing.xxxl }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {backendDown ? (
          <View style={styles.backendDownBanner} testID="banner-backend-down">
            <Feather name="wifi-off" size={16} color="#fff" />
            <ThemedText variant="caption" color="#fff" style={{ flex: 1 }}>
              Servern är otillgänglig — kontrollera din anslutning och försök igen.
            </ThemedText>
          </View>
        ) : null}

        <View style={styles.header}>
          <Image
            source={branding.logoUrl ? { uri: branding.logoUrl } : FALLBACK_LOGO}
            style={styles.logoImage}
            resizeMode="contain"
            defaultSource={FALLBACK_LOGO}
          />
          <ThemedText variant="body" color="rgba(255,255,255,0.7)">
            {branding.companyName} Field Service
          </ThemedText>
        </View>

        <View style={styles.form}>
          <ThemedText variant="body" color="rgba(255,255,255,0.8)" style={styles.pinLabel}>
            Logga in med e-post och PIN-kod
          </ThemedText>
          <View style={styles.emailPinSection}>
            <View style={styles.inputContainer}>
              <Feather name="mail" size={20} color={Colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="E-postadress"
                placeholderTextColor={Colors.textMuted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                testID="input-email"
              />
            </View>
            <View style={styles.inputContainer}>
              <Feather name="hash" size={20} color={Colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, styles.pinInput]}
                placeholder="PIN-kod"
                placeholderTextColor={Colors.textMuted}
                value={pin}
                onChangeText={(text) => setPin(text.replace(/[^0-9]/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry
                textAlign="center"
                testID="input-email-pin"
              />
            </View>
          </View>

          {error ? (
            <View style={[styles.errorContainer, rateLimited ? styles.rateLimitContainer : null]}>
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
            style={[
              styles.loginButton,
              { backgroundColor: rateLimited ? Colors.textMuted : themeColors.secondary },
              (isLoading || rateLimited) ? styles.loginButtonDisabled : null,
            ]}
            onPress={handleLogin}
            disabled={isLoading || rateLimited}
            testID="button-login"
          >
            {isLoading ? (
              <ActivityIndicator color={Colors.textInverse} />
            ) : rateLimited ? (
              <>
                <Feather name="clock" size={20} color="rgba(255,255,255,0.6)" />
                <ThemedText variant="subheading" color="rgba(255,255,255,0.6)" style={{ fontSize: FontSize.lg }}>
                  Vänta {rateLimitSecondsLeft}s
                </ThemedText>
              </>
            ) : (
              <>
                <ThemedText
                  variant="subheading"
                  color={Colors.textInverse}
                  style={{ fontSize: FontSize.lg }}
                >
                  Logga in
                </ThemedText>
                <Feather name="arrow-right" size={20} color={Colors.textInverse} />
              </>
            )}
          </Pressable>

          {biometricAvailable && !biometricTriggering ? (
            <Pressable
              style={styles.biometricButton}
              onPress={triggerBiometricLogin}
              testID="button-biometric"
            >
              <Feather name="cpu" size={20} color="rgba(255,255,255,0.8)" />
              <ThemedText variant="body" color="rgba(255,255,255,0.8)">
                Logga in med Face ID / fingeravtryck
              </ThemedText>
            </Pressable>
          ) : biometricTriggering ? (
            <View style={styles.biometricButton}>
              <ActivityIndicator size="small" color="rgba(255,255,255,0.8)" />
              <ThemedText variant="body" color="rgba(255,255,255,0.8)">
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
      </KeyboardAvoidingView>

      <Modal
        visible={showBiometricPrompt}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBiometricPrompt(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Feather name="cpu" size={32} color={Colors.primary} />
            </View>
            <ThemedText variant="subheading" style={styles.modalTitle}>
              Aktivera biometrisk inloggning?
            </ThemedText>
            <ThemedText variant="caption" color={Colors.textMuted} style={styles.modalBody}>
              Logga in snabbare nästa gång med Face ID eller fingeravtryck — perfekt när du har handskar.
            </ThemedText>
            <Pressable
              style={styles.modalConfirmBtn}
              onPress={confirmEnableBiometric}
              testID="button-enable-biometric"
            >
              <Feather name="check" size={18} color={Colors.textInverse} />
              <ThemedText variant="body" color={Colors.textInverse} style={{ fontFamily: 'Inter_600SemiBold' }}>
                Ja, aktivera
              </ThemedText>
            </Pressable>
            <Pressable
              style={styles.modalDeclineBtn}
              onPress={declineBiometric}
              testID="button-decline-biometric"
            >
              <ThemedText variant="caption" color={Colors.textMuted}>
                Inte nu
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

// Themed style factory: see useThemedStyles in BrandingContext.
const createLoginStyles = () => StyleSheet.create({
  backendDownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(220,38,38,0.85)',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
  },
  logoImage: {
    width: 200,
    height: 56,
    marginBottom: Spacing.lg,
  },
  form: {
    gap: Spacing.lg,
  },
  emailPinSection: {
    gap: Spacing.md,
  },
  pinLabel: {
    textAlign: 'center',
  },
  pinInput: {
    fontSize: FontSize.xxl,
    letterSpacing: 12,
    fontFamily: 'Inter_600SemiBold',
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
    paddingHorizontal: Spacing.sm,
  },
  rateLimitContainer: {
    backgroundColor: 'rgba(255, 165, 0, 0.12)',
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.secondary,
    borderRadius: BorderRadius.lg,
    height: 56,
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  version: {
    textAlign: 'center',
    marginTop: Spacing.xxxl,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xxl,
    alignItems: 'center',
    gap: Spacing.md,
    width: '100%',
  },
  modalIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.infoLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  modalTitle: {
    textAlign: 'center',
  },
  modalBody: {
    textAlign: 'center',
    lineHeight: 20,
  },
  modalConfirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.lg,
    height: 52,
    width: '100%',
    marginTop: Spacing.sm,
  },
  modalDeclineBtn: {
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
});
