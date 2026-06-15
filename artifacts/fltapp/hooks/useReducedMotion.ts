import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useReduceMotionPref } from '../context/BrandingContext';

/**
 * Effective "reduce motion" flag for non-essential animations.
 *
 * Combines the platform accessibility setting (iOS/Android "Reduce Motion",
 * web `prefers-reduced-motion`) with the in-app user override. The in-app
 * override (Settings → Tillgänglighet) can force reduced motion on even when the
 * OS setting is off; it never re-enables motion the OS asked to suppress.
 *
 * Use this to skip or freeze decorative/looping animations (pulses, shimmers,
 * attention loops). Do NOT use it to disable functional transitions that convey
 * state (e.g. navigation, expand/collapse) beyond making them instant.
 */
export function useReducedMotion(): boolean {
  const [userPref] = useReduceMotionPref();
  const [systemReduce, setSystemReduce] = useState(false);

  useEffect(() => {
    let mounted = true;

    if (Platform.OS === 'web') {
      const mq =
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-reduced-motion: reduce)')
          : null;
      if (!mq) return;
      setSystemReduce(mq.matches);
      const handler = () => {
        if (mounted) setSystemReduce(mq.matches);
      };
      mq.addEventListener?.('change', handler);
      return () => {
        mounted = false;
        mq.removeEventListener?.('change', handler);
      };
    }

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setSystemReduce(!!enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled: boolean) => {
      if (mounted) setSystemReduce(!!enabled);
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  return userPref || systemReduce;
}
