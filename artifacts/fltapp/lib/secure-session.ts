import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Standalone secure-session storage. Intentionally has NO imports from
// query-client / AuthContext so it can be used by both without creating an
// import cycle.
//
// Trusted-device model (spec: "logga in en gång"): the session token and the
// driver's login credentials live in the device's secure store so the app can
// stay signed in indefinitely and unlock locally (biometric or PIN) without
// re-contacting the server. The non-sensitive user resource stays in
// AsyncStorage (it can exceed SecureStore's small per-value limit).

const isWeb = Platform.OS === 'web';

// SecureStore keys (native). expo-local-authentication is unavailable on web,
// so on web we fall back to AsyncStorage-backed keys for the same values.
const TOKEN_KEY = 'session_token';
// Reuse the historical credential key names so credentials already saved by the
// login screen on existing devices are picked up without a re-login.
const EMAIL_KEY = 'saved_email';
const PIN_KEY = 'saved_pin';

// AsyncStorage keys.
const RESOURCE_KEY = '@auth_resource';
const LEGACY_AUTH_KEY = 'auth'; // pre-trusted-device combined { resource, token }

async function secureSet(key: string, value: string): Promise<void> {
  if (isWeb) {
    await AsyncStorage.setItem(`@ss_${key}`, value);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(key, value);
}

async function secureGet(key: string): Promise<string | null> {
  if (isWeb) {
    return AsyncStorage.getItem(`@ss_${key}`);
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
}

async function secureDelete(key: string): Promise<void> {
  if (isWeb) {
    await AsyncStorage.removeItem(`@ss_${key}`);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.deleteItemAsync(key);
}

export interface StoredSession {
  resource: any | null;
  token: string | null;
}

export interface StoredCredentials {
  email: string | null;
  pin: string | null;
}

// One-time migration: move a legacy AsyncStorage { resource, token } blob into
// secure storage so existing users are NOT logged out on upgrade. The legacy
// (plaintext) token is only stripped after the secure write is verified.
async function migrateLegacy(): Promise<void> {
  try {
    const existing = await secureGet(TOKEN_KEY);
    if (existing) return; // already migrated / already on the new layout
    const legacy = await AsyncStorage.getItem(LEGACY_AUTH_KEY);
    if (!legacy) return;
    const parsed = JSON.parse(legacy);
    const token: string | undefined = parsed?.token;
    const resource = parsed?.resource ?? parsed?.user ?? null;
    if (!token) return;
    await secureSet(TOKEN_KEY, token);
    if (resource) await AsyncStorage.setItem(RESOURCE_KEY, JSON.stringify(resource));
    const verify = await secureGet(TOKEN_KEY);
    if (verify === token) {
      await AsyncStorage.removeItem(LEGACY_AUTH_KEY);
    }
  } catch {
    // Best-effort: a failed migration must never crash startup. The legacy
    // blob is left intact so a later attempt can retry.
  }
}

export async function getSessionToken(): Promise<string | null> {
  try {
    const direct = await secureGet(TOKEN_KEY);
    if (direct) return direct;
    await migrateLegacy();
    return await secureGet(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function getStoredSession(): Promise<StoredSession> {
  await migrateLegacy();
  const token = await getSessionToken();
  let resource: any = null;
  try {
    const raw = await AsyncStorage.getItem(RESOURCE_KEY);
    if (raw) resource = JSON.parse(raw);
  } catch {
    resource = null;
  }
  return { resource, token };
}

export async function saveSession(resource: any, token: string): Promise<void> {
  await secureSet(TOKEN_KEY, token);
  await AsyncStorage.setItem(RESOURCE_KEY, JSON.stringify(resource));
  // Never leave the token sitting in plaintext AsyncStorage.
  await AsyncStorage.removeItem(LEGACY_AUTH_KEY);
}

export async function clearSession(): Promise<void> {
  await secureDelete(TOKEN_KEY);
  await AsyncStorage.removeItem(RESOURCE_KEY);
  await AsyncStorage.removeItem(LEGACY_AUTH_KEY);
}

// Login credentials kept on the trusted device for local PIN unlock and silent
// re-authentication when a live token expires. Cleared on logout (device revoke).
export async function saveCredentials(email: string, pin: string): Promise<void> {
  await secureSet(EMAIL_KEY, email);
  await secureSet(PIN_KEY, pin);
}

export async function getCredentials(): Promise<StoredCredentials> {
  try {
    const email = await secureGet(EMAIL_KEY);
    const pin = await secureGet(PIN_KEY);
    return { email, pin };
  } catch {
    return { email: null, pin: null };
  }
}

export async function clearCredentials(): Promise<void> {
  await secureDelete(EMAIL_KEY);
  await secureDelete(PIN_KEY);
}
