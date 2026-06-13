import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '../lib/query-client';
import {
  getStoredSession,
  saveSession,
  clearSession,
  saveCredentials,
  getCredentials,
  clearCredentials,
} from '../lib/secure-session';
import type { Resource, GpsPosition } from '../types';
import { FIELD_APP_ALLOWED_ROLES } from '../types';
import { getSettings, loadGlobalSettings, DEFAULT_AUTO_LOCK_MINUTES } from '../lib/settings';

// OBS: AsyncStorage-nycklar nedan är medvetet varumärkesneutrala (ingen "plannix-"/"traivo-"-prefix).
// Att byta dem skulle radera lagrad auth/aktivitet/online-status för befintliga fältanvändare vid uppgradering.
// Se attached_assets/Pasted-Summering-till-Plannix-Go-...txt avsnitt 3 för bakgrund.
const PROFILES_CACHE_KEY = '@resource_profiles';
// Hur länge appen får ligga i bakgrunden innan den låser sig igen. Värdet är
// konfigurerbart (Inställningar → Säkerhet); default är 5 minuter — tillräckligt
// kort för att skydda en obevakad telefon, men tillräckligt långt för att snabba
// hopp till kartan/kameran inte ska kräva en ny upplåsning varje gång.
function getLockAfterBackgroundMs(): number {
  const minutes = getSettings().autoLockMinutes ?? DEFAULT_AUTO_LOCK_MINUTES;
  return minutes * 60 * 1000;
}

async function fetchAndCacheProfiles(authToken: string): Promise<void> {
  try {
    const data = await apiRequest('GET', '/api/mobile/my-profiles', undefined, authToken);
    if (data.success && Array.isArray(data.assignments)) {
      await AsyncStorage.setItem(PROFILES_CACHE_KEY, JSON.stringify(data.assignments));
    }
  } catch {
  }
}

async function registerPushToken(authToken: string): Promise<void> {
  try {
    const Notifications = await import('expo-notifications');
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    const tokenData = await Notifications.getExpoPushTokenAsync();
    const expoPushToken = tokenData.data;

    await apiRequest('POST', '/api/mobile/push-token', {
      expoPushToken,
      platform: Platform.OS,
    }, authToken);
  } catch (e) {
    console.log('Push token registration skipped (expected in Expo Go):', e);
  }
}

async function unregisterPushToken(authToken: string | null): Promise<void> {
  try {
    await apiRequest('DELETE', '/api/mobile/push-token', {}, authToken);
  } catch (e) {
    console.log('Push token unregistration failed:', e);
  }
}

interface StartPosition {
  latitude: number;
  longitude: number;
  date: string;
}

interface AuthContextType {
  user: Resource | null;
  token: string | null;
  isLoading: boolean;
  isLocked: boolean;
  isObscured: boolean;
  isOnline: boolean;
  startPosition: StartPosition | null;
  setIsOnline: (online: boolean) => void;
  unlock: () => void;
  lock: () => void;
  login: (username: string, password: string, pin?: string, email?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isLoading: true,
  isLocked: false,
  isObscured: false,
  isOnline: false,
  startPosition: null,
  setIsOnline: () => {},
  unlock: () => {},
  lock: () => {},
  login: async () => {},
  logout: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

const ONLINE_STATUS_KEY = '@driver_online_status';
const START_POSITION_KEY = '@driver_start_position';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function captureCurrentPosition(): Promise<{ latitude: number; longitude: number } | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  try {
    const Location = await import('expo-location');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Resource | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  // Immediate privacy cover whenever the app leaves the foreground. This hides
  // sensitive content from the OS app-switcher snapshot and from the brief
  // window on resume before we decide whether a full re-lock is required.
  const [isObscured, setIsObscured] = useState(false);
  const [isOnline, setIsOnlineState] = useState(false);
  const [startPosition, setStartPosition] = useState<StartPosition | null>(null);
  const initialLoadCompleteRef = useRef(false);
  const backgroundedAtRef = useRef<number | null>(null);

  const setIsOnline = async (online: boolean) => {
    const previousOnline = isOnline;
    if (token) {
      try {
        await apiRequest('POST', '/api/mobile/status', { online }, token);
        setIsOnlineState(online);
        await AsyncStorage.setItem(ONLINE_STATUS_KEY, JSON.stringify(online));

        if (online) {
          const today = getTodayDateString();
          const needsCapture = !startPosition || startPosition.date !== today;
          if (needsCapture) {
            const pos = await captureCurrentPosition();
            if (pos) {
              const sp: StartPosition = { latitude: pos.latitude, longitude: pos.longitude, date: today };
              setStartPosition(sp);
              await AsyncStorage.setItem(START_POSITION_KEY, JSON.stringify(sp));
            }
          }
        }
      } catch (err) {
        console.error('Failed to update online status on server:', err);
        setIsOnlineState(previousOnline);
      }
    } else {
      setIsOnlineState(online);
      await AsyncStorage.setItem(ONLINE_STATUS_KEY, JSON.stringify(online));
    }
  };

  const unlock = useCallback(() => {
    backgroundedAtRef.current = null;
    setIsLocked(false);
  }, []);

  // Manuell omedelbar låsning ("Lås appen nu"). Gör samma sak som auto-låset men
  // utan att vänta på bakgrundstiden — användbart när telefonen lämnas över.
  const lock = useCallback(() => {
    backgroundedAtRef.current = null;
    setIsLocked(true);
  }, []);

  useEffect(() => {
    loadStoredAuth();
    // Ladda sparade inställningar tidigt så att auto-lås-timern respekterar
    // användarens val även om Inställningar-skärmen inte öppnats denna session.
    loadGlobalSettings();
  }, []);

  // Re-lock behind biometric/PIN when the app returns to the foreground after
  // being backgrounded a while. Cold start always locks (see loadStoredAuth).
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        // Promote to a full lock if we were away long enough, then drop the
        // privacy cover. Both state updates batch into one render, so the lock
        // overlay is already mounted when the cover is removed — no flash.
        if (user && token && bgAt && Date.now() - bgAt > getLockAfterBackgroundMs()) {
          setIsLocked(true);
        }
        setIsObscured(false);
      } else if (state === 'background' || state === 'inactive') {
        if (backgroundedAtRef.current == null) {
          backgroundedAtRef.current = Date.now();
        }
        // Cover the screen immediately so the app-switcher snapshot and any
        // pre-lock resume frame never expose authenticated content.
        if (user && token) {
          setIsObscured(true);
        }
      }
    });

    return () => subscription.remove();
  }, [user, token]);

  async function loadStoredAuth() {
    try {
      const onlineStored = await AsyncStorage.getItem(ONLINE_STATUS_KEY);
      if (onlineStored !== null) {
        setIsOnlineState(JSON.parse(onlineStored));
      }

      const spStored = await AsyncStorage.getItem(START_POSITION_KEY);
      if (spStored) {
        const parsed: StartPosition = JSON.parse(spStored);
        if (parsed.date === getTodayDateString()) {
          setStartPosition(parsed);
        } else {
          await AsyncStorage.removeItem(START_POSITION_KEY);
        }
      }

      const { resource: storedResource, token: storedToken } = await getStoredSession();
      if (storedToken) {
        // Restore the trusted session, but ALWAYS treat a restored session as
        // locked — entry is gated behind a biometric/PIN unlock even on an
        // unlocked phone. The lock is set before isLoading flips to false so the
        // home screen never flashes before the lock overlay appears.
        setUser(storedResource);
        setToken(storedToken);
        setIsLocked(true);
        try {
          const meData = await apiRequest('GET', '/api/mobile/me', undefined, storedToken);
          const freshResource = meData.resource || storedResource;
          if (meData.resource) {
            setUser(meData.resource);
            await saveSession(meData.resource, storedToken);
          }
          if (isRoleAllowed(freshResource?.role)) {
            fetchAndCacheProfiles(storedToken);
          }
        } catch (err: any) {
          const status = err?.status;
          if (status === 401 || status === 403) {
            // Token rejected (e.g. expired live token). Silently re-login with
            // the saved credentials — this refreshes the session behind the
            // lock and must NOT unlock the UI. Only if that fails do we drop the
            // session and fall back to the login screen.
            const reauthed = await trySilentReauth();
            if (!reauthed) {
              await clearSession();
              await clearCredentials();
              setUser(null);
              setToken(null);
              setIsLocked(false);
            }
          }
          // Network error or 5xx: keep the cached session (offline-friendly) and
          // stay locked. The driver unlocks and works against cached data.
        }
      }
    } catch (e) {
      console.error('Failed to load auth:', e);
    } finally {
      initialLoadCompleteRef.current = true;
      setIsLoading(false);
    }
  }

  function isRoleAllowed(role?: string): boolean {
    if (!role) return true;
    const normalized = role.toLowerCase().trim();
    return (FIELD_APP_ALLOWED_ROLES as readonly string[]).includes(normalized);
  }

  async function trySilentReauth(): Promise<boolean> {
    try {
      const { email, pin } = await getCredentials();
      if (!email || !pin) return false;
      const data = await apiRequest('POST', '/api/mobile/login', { email, pin });
      const resource = data.resource || data.user;
      if (!data.token) return false;
      setUser(resource);
      setToken(data.token);
      await saveSession(resource, data.token);
      if (isRoleAllowed(resource?.role)) {
        fetchAndCacheProfiles(data.token);
      }
      return true;
    } catch {
      return false;
    }
  }

  async function login(username: string, password: string, pin?: string, email?: string) {
    if (!initialLoadCompleteRef.current) {
      console.warn('Login called before initial auth load completed, waiting...');
      await new Promise<void>((resolve) => {
        const check = setInterval(() => {
          if (initialLoadCompleteRef.current) {
            clearInterval(check);
            resolve();
          }
        }, 50);
      });
    }
    const body: any = email && pin ? { email, pin } : { username, password };
    const data = await apiRequest('POST', '/api/mobile/login', body);
    const resource = data.resource || data.user;
    // A successful manual login is an explicit identity check — the device is
    // trusted and the app is unlocked.
    setUser(resource);
    setToken(data.token);
    setIsLocked(false);
    await saveSession(resource, data.token);
    // Remember email + PIN on this device so the app can unlock locally (PIN
    // fallback when biometrics are unavailable) and silently refresh an expired
    // token. Cleared on logout (device revoke).
    if (email && pin) {
      await saveCredentials(email, pin);
    }
    if (resource?.role && !isRoleAllowed(resource.role)) {
      return;
    }
    registerPushToken(data.token);
    fetchAndCacheProfiles(data.token);
  }

  async function logout() {
    await unregisterPushToken(token);
    try {
      await apiRequest('POST', '/api/mobile/logout', {}, token);
    } catch (err) {
      console.error('Logout API call failed:', err);
    }
    setUser(null);
    setToken(null);
    setStartPosition(null);
    setIsLocked(false);
    // Full device revoke: drop the session AND the saved credentials/biometric
    // keys so a lost or handed-off device can be cut off and cannot silently log
    // back in.
    await clearSession();
    await clearCredentials();
    await AsyncStorage.removeItem(START_POSITION_KEY);
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, isLocked, isObscured, isOnline, startPosition, setIsOnline, unlock, lock, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
