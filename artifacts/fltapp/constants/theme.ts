import { Dimensions, Platform } from 'react-native';
import { DarkColors } from './darkTheme';

const { width, height } = Dimensions.get('window');

// Brand colors live in a mutable store so tenant branding can override them at
// runtime via setBrandColors(). The exported `Colors` object below uses
// getters so any read of Colors.primary etc. always returns the current
// tenant brand value, regardless of when the consumer was evaluated.
const _brandStore = {
  primary: '#1B4B6B',
  primaryLight: '#2A6496',
  primaryDark: '#0E2F4A',
  secondary: '#4A9B9B',
  secondaryLight: '#5AABAB',
  accent: '#7DBFB0',
  accentLight: '#B0D9D2',
};

export type BrandColors = typeof _brandStore;

export const PLANNIX_DEFAULT_BRAND_COLORS: BrandColors = { ..._brandStore };

export function setBrandColors(next: Partial<BrandColors>): void {
  if (next.primary) _brandStore.primary = next.primary;
  if (next.primaryLight) _brandStore.primaryLight = next.primaryLight;
  if (next.primaryDark) _brandStore.primaryDark = next.primaryDark;
  if (next.secondary) _brandStore.secondary = next.secondary;
  if (next.secondaryLight) _brandStore.secondaryLight = next.secondaryLight;
  if (next.accent) _brandStore.accent = next.accent;
  if (next.accentLight) _brandStore.accentLight = next.accentLight;
}

export function resetBrandColors(): void {
  Object.assign(_brandStore, PLANNIX_DEFAULT_BRAND_COLORS);
}

// Dark mode store — toggled by BrandingContext when theme preference changes
const _darkStore = { isDark: false };

export function setDarkMode(isDark: boolean): void {
  _darkStore.isDark = isDark;
}

export function getDarkMode(): boolean {
  return _darkStore.isDark;
}

// High-contrast / sunlight store — toggled by BrandingContext. When enabled,
// surfaces, text, borders and semantic backgrounds switch to a maximum-contrast
// palette so the UI stays legible in bright cab/sunlight conditions and for
// drivers with low vision. Brand identity colours are intentionally left
// untouched. Works on top of either the light or the dark base.
const _contrastStore = { highContrast: false };

export function setHighContrast(on: boolean): void {
  _contrastStore.highContrast = on;
}

export function getHighContrast(): boolean {
  return _contrastStore.highContrast;
}

// Light base surface/text/border tokens (the calm off-white field palette).
const LightTokens = {
  background: '#EDF3F7',
  surface: '#F8FBFD',
  surfaceElevated: '#F8FBFD',
  card: '#F8FBFD',
  cardElevated: '#F2F7FA',
  text: '#1A202C',
  textSecondary: '#4A5568',
  textMuted: '#718096',
  border: '#C5D5DC',
  borderLight: '#DDE8EE',
  divider: '#EEF4F7',
  overlay: 'rgba(0,0,0,0.5)',
  successLight: '#C6F6D5',
  warningLight: '#FADE8B',
  dangerLight: '#F8C9C4',
  infoLight: '#A8CDE8',
};

// High-contrast overlays (one for a light base, one for a dark base). Pure
// black/white text on solid surfaces, solid borders, and stronger, more
// saturated semantic tints for unmistakable status backgrounds.
const HighContrastLight = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  card: '#FFFFFF',
  cardElevated: '#FFFFFF',
  text: '#000000',
  textSecondary: '#1A1A1A',
  textMuted: '#333333',
  border: '#000000',
  borderLight: '#3A3A3A',
  divider: '#666666',
  overlay: 'rgba(0,0,0,0.75)',
  success: '#136B3A',
  successLight: '#D6F5E1',
  warning: '#7A4E00',
  warningLight: '#FFE6A8',
  danger: '#9B1B0E',
  dangerLight: '#FAD0CB',
  info: '#0B3D6B',
  infoLight: '#CCE2F5',
};
const HighContrastDark = {
  background: '#000000',
  surface: '#0A0A0A',
  surfaceElevated: '#161616',
  card: '#0A0A0A',
  cardElevated: '#161616',
  text: '#FFFFFF',
  textSecondary: '#EDEDED',
  textMuted: '#CCCCCC',
  border: '#FFFFFF',
  borderLight: '#BFBFBF',
  divider: '#888888',
  overlay: 'rgba(0,0,0,0.88)',
  success: '#3DDC84',
  successLight: '#123524',
  warning: '#FFC247',
  warningLight: '#3A2A00',
  danger: '#FF6B5E',
  dangerLight: '#3A1411',
  info: '#5FB0FF',
  infoLight: '#0A2740',
};

type ThemeToken = keyof typeof LightTokens;

// Resolve a surface/text/border token through the current contrast + dark
// state. High contrast wins over dark; otherwise dark falls back to the dark
// palette and finally the light base.
function tok(name: ThemeToken): string {
  if (_contrastStore.highContrast) {
    return (_darkStore.isDark ? HighContrastDark : HighContrastLight)[name];
  }
  if (_darkStore.isDark) {
    return (DarkColors as Record<string, string>)[name];
  }
  return LightTokens[name];
}

// Resolve a full semantic colour (success/warning/danger/info). These are
// identical between light and dark today, so only high contrast overrides them.
function semantic(base: string, hcKey: 'success' | 'warning' | 'danger' | 'info'): string {
  if (_contrastStore.highContrast) {
    return (_darkStore.isDark ? HighContrastDark : HighContrastLight)[hcKey];
  }
  return base;
}

export const Colors = {
  // Brand colors (always via getters — tenant-overridable)
  get primary() { return _brandStore.primary; },
  get primaryLight() { return _brandStore.primaryLight; },
  get primaryDark() { return _brandStore.primaryDark; },
  get secondary() { return _brandStore.secondary; },
  get secondaryLight() { return _brandStore.secondaryLight; },
  get accent() { return _brandStore.accent; },
  get accentLight() { return _brandStore.accentLight; },

  // Semantic colours — dark- and high-contrast aware. The base hue is shared
  // between light and dark; high contrast swaps to a stronger variant.
  get success() { return semantic('#2F855A', 'success'); },
  get successLight() { return tok('successLight'); },
  get warning() { return semantic('#E6A817', 'warning'); },
  get warningLight() { return tok('warningLight'); },
  get danger() { return semantic('#C0392B', 'danger'); },
  get dangerLight() { return tok('dangerLight'); },
  get info() { return semantic('#2A6496', 'info'); },
  get infoLight() { return tok('infoLight'); },

  // Surface colours — dark-mode + high-contrast aware. In light mode we
  // deliberately avoid pure white (#FFFFFF) on large surfaces to cut glare in
  // bright cab/sunlight conditions: the app canvas uses a calm off-white and
  // cards sit a touch lighter so elevation still reads. High contrast switches
  // to solid white/black for maximum legibility in direct sunlight.
  get background() { return tok('background'); },
  get surface() { return tok('surface'); },
  get surfaceElevated() { return tok('surfaceElevated'); },
  get card() { return tok('card'); },
  get cardElevated() { return tok('cardElevated'); },

  // Text colours
  get text() { return tok('text'); },
  get textSecondary() { return tok('textSecondary'); },
  get textMuted() { return tok('textMuted'); },
  textInverse: '#FFFFFF',

  // Border & divider
  get border() { return tok('border'); },
  get borderLight() { return tok('borderLight'); },
  get divider() { return tok('divider'); },

  get overlay() { return tok('overlay'); },

  // Status colours (unchanged between themes)
  statusNy: '#6B7C8C',
  statusSkapad: '#95A5A6',
  statusPlanerad: '#7DBFB0',
  statusPlaneradPre: '#7DBFB0',
  statusPlaneradResurs: '#4A9B9B',
  statusPlaneradLas: '#1B4B6B',
  statusPaborjad: '#2A6496',
  statusUtford: '#4A9B9B',
  statusAvslutad: '#4A9B9B',
  statusFakturerad: '#7DBFB0',
  statusImpossible: '#C0392B',

  statusPlanned: '#6B7C8C',
  statusDispatched: '#2A6496',
  statusEnRoute: '#E67E22',
  statusOnSite: '#4A9B9B',
  statusInProgress: '#7DBFB0',
  statusCompleted: '#4A9B9B',
  statusFailed: '#C0392B',
  statusCancelled: '#95A5A6',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

// Base (unscaled) typography ladder. The exported `FontSize` below multiplies
// these by the user's accessibility text-size choice via _textScaleStore, so any
// read of FontSize.md etc. always reflects the current scale. Layout-affecting
// tokens (Spacing, BorderRadius, IconSize) are deliberately NOT scaled so larger
// text grows within existing containers instead of breaking layouts.
export const FONT_SIZE_BASE = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 30,
  title: 36,
} as const;

// Allowed text-size scale multipliers. Capped at 1.3 so the largest setting
// stays inside existing layouts.
export const TEXT_SCALE_MIN = 0.9;
export const TEXT_SCALE_MAX = 1.3;

const _textScaleStore = { scale: 1 };

export function setTextScale(scale: number): void {
  _textScaleStore.scale = Math.max(TEXT_SCALE_MIN, Math.min(TEXT_SCALE_MAX, scale));
}

export function getTextScale(): number {
  return _textScaleStore.scale;
}

function scaledFont(base: number): number {
  return Math.round(base * _textScaleStore.scale);
}

export const FontSize = {
  get xs() { return scaledFont(FONT_SIZE_BASE.xs); },
  get sm() { return scaledFont(FONT_SIZE_BASE.sm); },
  get md() { return scaledFont(FONT_SIZE_BASE.md); },
  get lg() { return scaledFont(FONT_SIZE_BASE.lg); },
  get xl() { return scaledFont(FONT_SIZE_BASE.xl); },
  get xxl() { return scaledFont(FONT_SIZE_BASE.xxl); },
  get xxxl() { return scaledFont(FONT_SIZE_BASE.xxxl); },
  get title() { return scaledFont(FONT_SIZE_BASE.title); },
};

export const BorderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  round: 999,
};

export const IconSize = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
};

export const Screen = {
  width,
  height,
  isSmall: width < 375,
};

export const Shadows = {
  sm: Platform.select({
    ios: {
      shadowColor: '#1B4B6B',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 2,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }),
  md: Platform.select({
    ios: {
      shadowColor: '#1B4B6B',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 6,
    },
    android: {
      elevation: 4,
    },
    default: {},
  }),
  lg: Platform.select({
    ios: {
      shadowColor: '#1B4B6B',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
    },
    android: {
      elevation: 8,
    },
    default: {},
  }),
};
