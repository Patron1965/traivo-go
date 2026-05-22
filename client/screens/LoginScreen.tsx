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

const FALLBACK_LOGO = require('../../assets/traivo-logo.png');

type LoginMode = 'pin' | 'email_pin' | 'credentials';

export function LoginScreen() {
  const styles = useThemedStyles(createLoginStyles);
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const { branding } = useBranding();
  const themeColors = useThemeColors();
  const [mode, setMode] = useState<LoginMode>('pin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [rateLimitSecondsLeft, setRateLimitSecondsLeft] = useState(0);
  const rateLimitTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [backendDown, setBackendDown] = useState(false);

  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricTriggering, setBiometricTriggering] = useState(false);
  const [showBiometricPrompt, setShowBiometricPrompt] = useState(false);
  const pendingPinRef = useRef<string>('');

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
          if (!savedPin || cancelled) return;
          setBiometricTriggering(true);
          const result = await LocalAuthentication.authenticateAsync({
            promptMessage: 'Logga in med biometri',
            cancelLabel: 'Avbryt',
            fallbackLabel: 'Använd PIN',
          });
          if (cancelled) return;
          if (result.success) {
            try {
              await login('', '', savedPin);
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
      if (!savedPin) {
        setBiometricTriggering(false);
        setError('Ingen sparad PIN. Logga in med PIN-kod.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Logga in med biometri',
        cancelLabel: 'Avbryt',
        fallbackLabel: 'Använd PIN',
      });
      if (result.success) {
        await login('', '', savedPin);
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
      await login('', '', pendingPinRef.current);
      const SecureStore = await import('expo-secure-store');
      await SecureStore.setItemAsync('saved_pin', pendingPinRef.current);
    } catch (e: any) {
      setError(e?.message || 'Inloggningen misslyckades. Kontrollera PIN-koden och försök igen.');
      setIsLoading(false);
    }
  }

  async function declineBiometric() {
    setShowBiometricPrompt(false);
    setIsLoading(true);
    try {
      await login('', '', pendingPinRef.current);
    } catch (e: any) {
      setError(e?.message || 'Inloggningen misslyckades.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleLogin() {
    if (mode === 'pin') {
      if (!pin.trim() || pin.length < 4) {
        setError('Ange en giltig PIN-kod (4-6 siffror)');
        return;
      }
    } else if (mode === 'email_pin') {
      if (!email.trim()) {
        setError('Ange din e-postadress');
        return;
      }
      if (!pin.trim() || pin.length < 4) {
        setError('Ange en giltig PIN-kod (4-6 siffror)');
        return;
      }
    } else {
      if (!username.trim() || !password.trim()) {
        setError('Ange användarnamn och lösenord');
        return;
      }
    }
    setIsLoading(true);
    setError('');
    try {
      if (mode === 'pin' && biometricAvailable && Platform.OS !== 'web') {
        const SecureStore = await import('expo-secure-store');
        const alreadySaved = await SecureStore.getItemAsync('saved_pin');
        if (!alreadySaved) {
          pendingPinRef.current = pin.trim();
          setIsLoading(false);
          setShowBiometricPrompt(true);
          return;
        }
        await login('', '', pin.trim());
      } else if (mode === 'pin') {
        await login('', '', pin.trim());
      } else if (mode === 'email_pin') {
        await login('', '', pin.trim(), email.trim());
      } else {
        await login(username.trim(), password.trim());
      }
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

  function switchMode(newMode: LoginMode) {
    if (mode === newMode) return;
    setMode(newMode);
    setError('');
    setPin('');
    setUsername('');
    setPassword('');
    setEmail('');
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

        <View style={styles.modeToggle}>
          <Pressable
            style={[styles.modeTab, mode === 'pin' ? styles.modeTabActive : null]}
            onPress={() => switchMode('pin')}
            testID="button-mode-pin"
          >
            <Feather name="hash" size={16} color={mode === 'pin' ? Colors.primary : 'rgba(255,255,255,0.6)'} />
            <ThemedText
              variant="caption"
              color={mode === 'pin' ? Colors.primary : 'rgba(255,255,255,0.6)'}
              style={styles.modeTabText}
            >
              PIN
            </ThemedText>
          </Pressable>
          <Pressable
            style={[styles.modeTab, mode === 'email_pin' ? styles.modeTabActive : null]}
            onPress={() => switchMode('email_pin')}
            testID="button-mode-email-pin"
          >
            <Feather name="mail" size={16} color={mode === 'email_pin' ? Colors.primary : 'rgba(255,255,255,0.6)'} />
            <ThemedText
              variant="caption"
              color={mode === 'email_pin' ? Colors.primary : 'rgba(255,255,255,0.6)'}
              style={styles.modeTabText}
            >
              E-post
            </ThemedText>
          </Pressable>
          <Pressable
            style={[styles.modeTab, mode === 'credentials' ? styles.modeTabActive : null]}
            onPress={() => switchMode('credentials')}
            testID="button-mode-credentials"
          >
            <Feather name="user" size={16} color={mode === 'credentials' ? Colors.primary : 'rgba(255,255,255,0.6)'} />
            <ThemedText
              variant="caption"
              color={mode === 'credentials' ? Colors.primary : 'rgba(255,255,255,0.6)'}
              style={styles.modeTabText}
            >
              Konto
            </ThemedText>
          </Pressable>
        </View>

        <View style={styles.form}>
          {mode === 'pin' ? (
            <View style={styles.pinSection}>
              <ThemedText variant="body" color="rgba(255,255,255,0.8)" style={styles.pinLabel}>
                Ange din PIN-kod
              </ThemedText>
              <View style={styles.inputContainer}>
                <Feather name="hash" size={20} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, styles.pinInput]}
                  placeholder="- - - -"
                  placeholderTextColor={Colors.textMuted}
                  value={pin}
                  onChangeText={(text) => setPin(text.replace(/[^0-9]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  secureTextEntry
                  textAlign="center"
                  testID="input-pin"
                />
              </View>
            </View>
          ) : mode === 'email_pin' ? (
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
          ) : (
            <>
              <View style={styles.inputContainer}>
                <Feather name="user" size={20} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Användarnamn"
                  placeholderTextColor={Colors.textMuted}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="input-username"
                />
              </View>

              <View style={styles.inputContainer}>
                <Feather name="lock" size={20} color={Colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Lösenord"
                  placeholderTextColor={Colors.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  testID="input-password"
                />
                <Pressable
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                  testID="button-toggle-password"
                >
                  <Feather
                    name={showPassword ? 'eye-off' : 'eye'}
                    size={20}
                    color={Colors.textMuted}
                  />
                </Pressable>
              </View>
            </>
          )}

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

          {biometricAvailable && mode === 'pin' && !biometricTriggering ? (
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
  modeToggle: {
    flexDirection: 'row',
    marginBottom: Spacing.xl,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: BorderRadius.lg,
    padding: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  modeTabActive: {
    backgroundColor: Colors.surface,
  },
  modeTabText: {
    fontSize: FontSize.sm,
  },
  form: {
    gap: Spacing.lg,
  },
  pinSection: {
    alignItems: 'center',
    gap: Spacing.md,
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
  eyeButton: {
    padding: Spacing.sm,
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
