import { useWindowDimensions } from 'react-native';

/**
 * Shortest-side threshold (in dp) above which a device is treated as a tablet.
 * 700 includes the iPad mini (744dp wide in portrait) while still excluding the
 * largest phones and unfolded foldables (shortest side <= ~680dp). Using the
 * shortest side keeps the classification stable across rotation.
 */
export const TABLET_MIN_SHORTEST_SIDE = 700;

export interface DeviceType {
  width: number;
  height: number;
  isLandscape: boolean;
  isPortrait: boolean;
  isTablet: boolean;
  isPhone: boolean;
  isTabletLandscape: boolean;
  isTabletPortrait: boolean;
}

/**
 * Central responsive hook. Backed by `useWindowDimensions` so it re-renders on
 * rotation (unlike `theme.Screen`, which is captured once at module load via
 * `Dimensions.get` and never updates). All layout branching for the tablet
 * adaptation should flow through this hook.
 */
export function useDeviceType(): DeviceType {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isPortrait = !isLandscape;
  const isTablet = Math.min(width, height) >= TABLET_MIN_SHORTEST_SIDE;
  const isPhone = !isTablet;

  return {
    width,
    height,
    isLandscape,
    isPortrait,
    isTablet,
    isPhone,
    isTabletLandscape: isTablet && isLandscape,
    isTabletPortrait: isTablet && isPortrait,
  };
}
