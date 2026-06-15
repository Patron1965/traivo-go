import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useDeviceType } from './useDeviceType';

/**
 * Runtime orientation control. `app.json` sets `orientation: "default"` (all
 * orientations allowed natively, required so iOS exposes landscape at all), and
 * this hook narrows that at runtime: phones stay locked to portrait, tablets are
 * unlocked to rotate freely.
 *
 * `expo-screen-orientation` is dynamically imported and guarded for web, where
 * it has no implementation. Failures are swallowed so a missing native module
 * never crashes the app.
 */
export function useOrientationLock(): void {
  const { isTablet } = useDeviceType();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let cancelled = false;

    (async () => {
      try {
        const ScreenOrientation = await import('expo-screen-orientation');
        if (cancelled) return;
        if (isTablet) {
          await ScreenOrientation.unlockAsync();
        } else {
          await ScreenOrientation.lockAsync(
            ScreenOrientation.OrientationLock.PORTRAIT_UP,
          );
        }
      } catch {
        // expo-screen-orientation unavailable (e.g. web) — ignore.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isTablet]);
}
