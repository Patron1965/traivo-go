import React, { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo, ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '../lib/query-client';
import {
  setBrandColors,
  resetBrandColors,
  setDarkMode,
  setTextScale,
  setHighContrast as setHighContrastStore,
  PLANNIX_DEFAULT_BRAND_COLORS,
  BrandColors,
} from '../constants/theme';
import { useAuth } from './AuthContext';

export type TenantBrandingColors = BrandColors;

export type ThemePreference = 'auto' | 'light' | 'dark';

/** User-facing text-size choices and their typography scale multipliers. */
export type TextSizePreference = 'small' | 'medium' | 'large' | 'xlarge';

export const TEXT_SIZE_SCALE: Record<TextSizePreference, number> = {
  small: 0.9,
  medium: 1,
  large: 1.15,
  xlarge: 1.3,
};

const THEME_PREF_KEY = '@traivo_theme_preference';
const TEXT_SIZE_KEY = '@traivo_text_size';
const HIGH_CONTRAST_KEY = '@traivo_high_contrast';
const REDUCE_MOTION_KEY = '@traivo_reduce_motion';

export interface TenantBranding {
  tenantId: string;
  companyName: string;
  logoUrl: string | null;
  colors: TenantBrandingColors;
}

/**
 * Name of the DOM event the dev/web test bridge listens for. Tests dispatch
 * `new CustomEvent(TEST_BRANDING_EVENT, { detail: { colors } })` to switch
 * the active brand colors in-place without hitting the server.
 */
export const TEST_BRANDING_EVENT = 'traivo:set-branding';

export interface TestBrandingEventDetail {
  colors: Partial<TenantBrandingColors>;
  tenantId?: string;
  companyName?: string;
  logoUrl?: string | null;
}

const PLANNIX_DEFAULT_BRANDING: TenantBranding = {
  tenantId: 'traivo-default',
  companyName: 'Traivo',
  logoUrl: null,
  colors: { ...PLANNIX_DEFAULT_BRAND_COLORS },
};

const BRANDING_CACHE_PREFIX = '@tenant_branding:';
const BRANDING_LAST_TENANT_KEY = '@tenant_branding_last_tenant';

interface BrandingContextValue {
  branding: TenantBranding;
  isLoading: boolean;
  refresh: () => Promise<void>;
  isDark: boolean;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  // Accessibility & readability
  textSize: TextSizePreference;
  setTextSize: (pref: TextSizePreference) => void;
  textScale: number;
  highContrast: boolean;
  setHighContrast: (on: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (on: boolean) => void;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: PLANNIX_DEFAULT_BRANDING,
  isLoading: false,
  refresh: async () => {},
  isDark: false,
  themePreference: 'auto',
  setThemePreference: () => {},
  textSize: 'medium',
  setTextSize: () => {},
  textScale: 1,
  highContrast: false,
  setHighContrast: () => {},
  reduceMotion: false,
  setReduceMotion: () => {},
});

export function useBranding() {
  return useContext(BrandingContext);
}

export function useIsDark(): boolean {
  return useContext(BrandingContext).isDark;
}

export function useThemePreference(): [ThemePreference, (pref: ThemePreference) => void] {
  const { themePreference, setThemePreference } = useContext(BrandingContext);
  return [themePreference, setThemePreference];
}

export function useTextSize(): [TextSizePreference, (pref: TextSizePreference) => void] {
  const { textSize, setTextSize } = useContext(BrandingContext);
  return [textSize, setTextSize];
}

export function useHighContrast(): [boolean, (on: boolean) => void] {
  const { highContrast, setHighContrast } = useContext(BrandingContext);
  return [highContrast, setHighContrast];
}

/**
 * User-set "reduce motion" override. Defaults to false (follow the OS setting);
 * when true it forces reduced motion regardless of the system preference. The
 * effective value should be read via the `useReducedMotion` hook, which ORs this
 * with the platform accessibility setting.
 */
export function useReduceMotionPref(): [boolean, (on: boolean) => void] {
  const { reduceMotion, setReduceMotion } = useContext(BrandingContext);
  return [reduceMotion, setReduceMotion];
}

/**
 * Returns the current tenant's brand colors. Use this at render time when a
 * style needs to react to tenant switches without remount. For non-brand
 * surfaces, importing `Colors` from theme.ts is fine — its brand fields are
 * getter-backed and always return the current tenant value.
 */
export function useThemeColors(): TenantBrandingColors {
  return useContext(BrandingContext).branding.colors;
}

/**
 * Memoized themed StyleSheet factory. The factory is re-run whenever the
 * tenant's brand colors OR dark mode preference changes, so any style that
 * reads from `Colors.primary`, `Colors.background` etc. inside the factory
 * will reflect the current tenant and theme without remounting the screen.
 */
export function useThemedStyles<T>(factory: (colors: TenantBrandingColors) => T): T {
  const ctx = useContext(BrandingContext);
  const colors = ctx.branding.colors;
  const isDark = ctx.isDark;
  // textScale + highContrast are included so factories that read FontSize.* /
  // Colors.* getters recompute when the user changes those accessibility
  // settings (the getters resolve against the mutable theme stores).
  const textScale = ctx.textScale;
  const highContrast = ctx.highContrast;
  return useMemo(() => factory(colors), [colors, isDark, textScale, highContrast, factory]);
}

function colorsEqual(a: TenantBrandingColors, b: TenantBrandingColors): boolean {
  return (
    a.primary === b.primary &&
    a.primaryLight === b.primaryLight &&
    a.primaryDark === b.primaryDark &&
    a.secondary === b.secondary &&
    a.secondaryLight === b.secondaryLight &&
    a.accent === b.accent &&
    a.accentLight === b.accentLight
  );
}

async function readCache(tenantId: string): Promise<TenantBranding | null> {
  try {
    const raw = await AsyncStorage.getItem(BRANDING_CACHE_PREFIX + tenantId);
    return raw ? (JSON.parse(raw) as TenantBranding) : null;
  } catch {
    return null;
  }
}

async function writeCache(tenantId: string, b: TenantBranding) {
  try {
    await AsyncStorage.setItem(BRANDING_CACHE_PREFIX + tenantId, JSON.stringify(b));
    await AsyncStorage.setItem(BRANDING_LAST_TENANT_KEY, tenantId);
  } catch {}
}

async function readLastTenantBranding(): Promise<TenantBranding | null> {
  try {
    const last = await AsyncStorage.getItem(BRANDING_LAST_TENANT_KEY);
    if (!last) return null;
    return await readCache(last);
  } catch {
    return null;
  }
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const [branding, setBrandingState] = useState<TenantBranding>(PLANNIX_DEFAULT_BRANDING);
  const [isLoading, setIsLoading] = useState(false);
  const lastAppliedColorsRef = useRef<TenantBrandingColors>(PLANNIX_DEFAULT_BRAND_COLORS);
  // Monotonically increasing request id; in-flight responses for older
  // tenants are discarded to avoid cross-tenant branding flicker on
  // rapid tenant switches.
  const requestIdRef = useRef(0);

  // Dark mode support
  const systemColorScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('auto');

  const isDark =
    themePreference === 'dark' ? true :
    themePreference === 'light' ? false :
    systemColorScheme === 'dark';

  // Persist theme preference to AsyncStorage
  const setThemePreference = useCallback(async (pref: ThemePreference) => {
    setThemePreferenceState(pref);
    try {
      await AsyncStorage.setItem(THEME_PREF_KEY, pref);
    } catch {}
  }, []);

  // Load persisted theme preference on startup
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_PREF_KEY);
        if (stored === 'auto' || stored === 'light' || stored === 'dark') {
          setThemePreferenceState(stored);
        }
      } catch {}
    })();
  }, []);

  // --- Accessibility & readability preferences ---
  const [textSize, setTextSizeState] = useState<TextSizePreference>('medium');
  const [highContrast, setHighContrastState] = useState(false);
  const [reduceMotion, setReduceMotionState] = useState(false);

  const textScale = TEXT_SIZE_SCALE[textSize];

  // Keep the mutable theme stores in sync DURING render (not in an effect).
  // React renders this provider before its children, so syncing here guarantees
  // that any child calling useThemedStyles in the same render pass reads the
  // fresh scaled FontSize.* / high-contrast / dark Colors.* values. An effect
  // would run only after children had already recomputed their memoized styles
  // against the stale store, leaving the toggles visually inert until the next
  // unrelated re-render. These setters are cheap, idempotent assignments.
  setDarkMode(isDark);
  setTextScale(textScale);
  setHighContrastStore(highContrast);

  const setTextSize = useCallback(async (pref: TextSizePreference) => {
    setTextSizeState(pref);
    try {
      await AsyncStorage.setItem(TEXT_SIZE_KEY, pref);
    } catch {}
  }, []);

  const setHighContrast = useCallback(async (on: boolean) => {
    setHighContrastState(on);
    try {
      await AsyncStorage.setItem(HIGH_CONTRAST_KEY, on ? '1' : '0');
    } catch {}
  }, []);

  const setReduceMotion = useCallback(async (on: boolean) => {
    setReduceMotionState(on);
    try {
      await AsyncStorage.setItem(REDUCE_MOTION_KEY, on ? '1' : '0');
    } catch {}
  }, []);

  // Restore persisted accessibility preferences on startup.
  useEffect(() => {
    (async () => {
      try {
        const [size, contrast, motion] = await Promise.all([
          AsyncStorage.getItem(TEXT_SIZE_KEY),
          AsyncStorage.getItem(HIGH_CONTRAST_KEY),
          AsyncStorage.getItem(REDUCE_MOTION_KEY),
        ]);
        if (size === 'small' || size === 'medium' || size === 'large' || size === 'xlarge') {
          setTextSizeState(size);
        }
        if (contrast === '1') setHighContrastState(true);
        if (motion === '1') setReduceMotionState(true);
      } catch {}
    })();
  }, []);

  const tenantId = user?.tenantId || null;

  const applyBranding = useCallback((b: TenantBranding) => {
    // Always push to the mutable theme store so components reading
    // `Colors.primary` directly (without a hook) still see fresh values
    // on next evaluation.
    setBrandColors(b.colors);
    if (!colorsEqual(b.colors, lastAppliedColorsRef.current)) {
      lastAppliedColorsRef.current = b.colors;
      // New colors object reference -> hooks (useThemeColors /
      // useThemedStyles) re-run and primary screens update in place
      // without losing scroll/state.
      setBrandingState(b);
    } else {
      // Keep object identity stable when nothing changed so memoized
      // styles don't get recomputed unnecessarily.
      setBrandingState(prev => (prev.tenantId === b.tenantId && prev.companyName === b.companyName && prev.logoUrl === b.logoUrl ? prev : { ...prev, ...b, colors: prev.colors }));
    }
  }, []);

  // On startup (no token yet), restore last-known branding so the login
  // screen remains white-labeled even when offline / before sign-in.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await readLastTenantBranding();
      if (!cancelled && cached) applyBranding(cached);
    })();
    return () => { cancelled = true; };
  }, [applyBranding]);

  const loadBranding = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    const activeTenantId = tenantId;
    const myRequestId = ++requestIdRef.current;
    const isStale = () => requestIdRef.current !== myRequestId;

    // Step 1: when active tenant changes, never keep the previous tenant's
    // branding visible. Show this tenant's cache if any, else Traivo default.
    let resolvedFromCache: TenantBranding | null = null;
    if (activeTenantId) {
      resolvedFromCache = await readCache(activeTenantId);
      if (isStale()) return;
      if (resolvedFromCache) {
        applyBranding(resolvedFromCache);
      } else {
        // No cached branding for this tenant — start from Traivo defaults so
        // we never show another tenant's colors/logo while we fetch.
        resetBrandColors();
        applyBranding(PLANNIX_DEFAULT_BRANDING);
      }
    }

    // Step 2: fetch fresh branding. On any failure, fall back deterministically
    // to cached(activeTenant) ?? Traivo default — never retain prior tenant.
    try {
      const data = await apiRequest('GET', '/api/mobile/tenant-branding', undefined, token);
      if (isStale()) return;
      if (data?.success && data.branding) {
        const fresh: TenantBranding = {
          ...PLANNIX_DEFAULT_BRANDING,
          ...data.branding,
          tenantId: activeTenantId || data.branding.tenantId || PLANNIX_DEFAULT_BRANDING.tenantId,
          colors: { ...PLANNIX_DEFAULT_BRANDING.colors, ...(data.branding.colors || {}) },
        };
        applyBranding(fresh);
        // Cache under the active tenant id (from auth) so the next boot
        // hits even when upstream omits the id. Also mirror under the
        // upstream id when it differs, without deleting other tenants'
        // caches (multi-tenant users keep all their brandings cached).
        if (activeTenantId) await writeCache(activeTenantId, fresh);
        if (data.branding.tenantId && data.branding.tenantId !== activeTenantId) {
          await writeCache(data.branding.tenantId, { ...fresh, tenantId: data.branding.tenantId });
        }
      }
    } catch (err) {
      if (isStale()) return;
      console.log('Tenant branding fetch failed, using fallback:', err);
      const fallback = resolvedFromCache ?? PLANNIX_DEFAULT_BRANDING;
      applyBranding(fallback);
    } finally {
      if (!isStale()) setIsLoading(false);
    }
  }, [token, tenantId, applyBranding]);

  useEffect(() => {
    if (token) loadBranding();
  }, [token, tenantId, loadBranding]);

  // Test-only branding switch bridge. Lets automated UI tests on the web
  // build push a new branding object via a DOM event without depending on
  // the server, so we can verify all converted screens react in place.
  // Active on web in __DEV__ OR when explicitly opted-in at build time
  // via EXPO_PUBLIC_ENABLE_TEST_BRIDGE=1, so the e2e Playwright suite can
  // run against a pre-exported (production-mode) web bundle without the
  // dev server.
  useEffect(() => {
    const testBridgeEnabled =
      // eslint-disable-next-line no-undef
      __DEV__ || process.env.EXPO_PUBLIC_ENABLE_TEST_BRIDGE === '1';
    if (!testBridgeEnabled) return;
    if (Platform.OS !== 'web') return;
    const w: Window | undefined =
      typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : undefined;
    if (!w) return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<TestBrandingEventDetail>).detail;
      const colors = detail?.colors;
      if (!colors || typeof colors !== 'object') return;
      const next: TenantBranding = {
        tenantId: detail.tenantId ?? `test-${Date.now()}`,
        companyName: detail.companyName ?? 'Test Tenant',
        logoUrl: detail.logoUrl ?? null,
        colors: { ...PLANNIX_DEFAULT_BRAND_COLORS, ...colors },
      };
      // Bypass server fetch / cache: apply directly so the test sees an
      // immediate, in-place re-render across all live-themed screens.
      requestIdRef.current++; // discard any in-flight loadBranding response
      applyBranding(next);
    };
    w.addEventListener(TEST_BRANDING_EVENT, handler as EventListener);
    return () => w.removeEventListener(TEST_BRANDING_EVENT, handler as EventListener);
  }, [applyBranding]);

  return (
    <BrandingContext.Provider value={{ branding, isLoading, refresh: loadBranding, isDark, themePreference, setThemePreference, textSize, setTextSize, textScale, highContrast, setHighContrast, reduceMotion, setReduceMotion }}>
      {children}
    </BrandingContext.Provider>
  );
}
