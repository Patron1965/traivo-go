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

export const Colors = {
  // Brand colors (always via getters — tenant-overridable)
  get primary() { return _brandStore.primary; },
  get primaryLight() { return _brandStore.primaryLight; },
  get primaryDark() { return _brandStore.primaryDark; },
  get secondary() { return _brandStore.secondary; },
  get secondaryLight() { return _brandStore.secondaryLight; },
  get accent() { return _brandStore.accent; },
  get accentLight() { return _brandStore.accentLight; },

  // Semantic colours — static in light mode, dark overrides in dark mode
  success: '#2F855A',
  get successLight() { return _darkStore.isDark ? DarkColors.successLight : '#C6F6D5'; },
  warning: '#E6A817',
  get warningLight() { return _darkStore.isDark ? DarkColors.warningLight : '#FADE8B'; },
  danger: '#C0392B',
  get dangerLight() { return _darkStore.isDark ? DarkColors.dangerLight : '#F8C9C4'; },
  info: '#2A6496',
  get infoLight() { return _darkStore.isDark ? DarkColors.infoLight : '#A8CDE8'; },

  // Surface colours — dark-mode aware. In light mode we deliberately avoid pure
  // white (#FFFFFF) on large surfaces to cut glare in bright cab/sunlight
  // conditions: the app canvas uses a calm off-white and cards sit a touch
  // lighter so elevation still reads.
  get background() { return _darkStore.isDark ? DarkColors.background : '#EDF3F7'; },
  get surface() { return _darkStore.isDark ? DarkColors.surface : '#F8FBFD'; },
  get surfaceElevated() { return _darkStore.isDark ? DarkColors.surfaceElevated : '#F8FBFD'; },
  get card() { return _darkStore.isDark ? DarkColors.card : '#F8FBFD'; },
  get cardElevated() { return _darkStore.isDark ? DarkColors.cardElevated : '#F2F7FA'; },

  // Text colours
  get text() { return _darkStore.isDark ? DarkColors.text : '#1A202C'; },
  get textSecondary() { return _darkStore.isDark ? DarkColors.textSecondary : '#4A5568'; },
  get textMuted() { return _darkStore.isDark ? DarkColors.textMuted : '#718096'; },
  textInverse: '#FFFFFF',

  // Border & divider
  get border() { return _darkStore.isDark ? DarkColors.border : '#C5D5DC'; },
  get borderLight() { return _darkStore.isDark ? DarkColors.borderLight : '#DDE8EE'; },
  get divider() { return _darkStore.isDark ? DarkColors.divider : '#EEF4F7'; },

  get overlay() { return _darkStore.isDark ? DarkColors.overlay : 'rgba(0,0,0,0.5)'; },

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

export const FontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 30,
  title: 36,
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
