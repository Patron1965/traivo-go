import React, { useMemo, useState, useEffect } from 'react';
import { View, Pressable, Animated } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useVoiceCommands } from '../hooks/useVoiceCommands';
import { VoiceCommandOverlay } from './home/VoiceCommandOverlay';
import { Colors } from '../constants/theme';
import { createHomeStyles } from '../screens/HomeScreen.styles';
import { useThemedStyles } from '../context/BrandingContext';
import { navigationRef, navigate, getRootState } from '../lib/navigation';
import type { Order } from '../types';

const ROUTE_BLOCKLIST = new Set<string>([
  'HomeTab',
  'AIAssistant',
  'ReportDeviation',
  'MaterialLog',
  'Inspection',
  'CameraCapture',
  'Signature',
  'CustomerSignOff',
  'Login',
  'Unauthorized',
]);

const TAB_ROUTES = new Set<string>(['HomeTab', 'OrdersTab', 'MapTab', 'TeamTab', 'MoreTab']);

function getActiveRouteName(state: any): string | undefined {
  if (!state || typeof state.index !== 'number') return undefined;
  const route = state.routes[state.index];
  if (route?.state) return getActiveRouteName(route.state);
  return route?.name;
}

function useCurrentRouteName(): string | undefined {
  const [routeName, setRouteName] = useState<string | undefined>(() =>
    getActiveRouteName(getRootState())
  );

  useEffect(() => {
    const unsubscribe = navigationRef.addListener('state', () => {
      setRouteName(getActiveRouteName(getRootState()));
    });
    return unsubscribe;
  }, []);

  return routeName;
}

const navAdapter = {
  navigate: (screen: string, params?: Record<string, unknown>) => navigate(screen, params),
};

export function VoiceFab() {
  const styles = useThemedStyles(createHomeStyles);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user, isOnline } = useAuth();
  const routeName = useCurrentRouteName();

  const { data: orders } = useQuery<Order[]>({
    queryKey: ['/api/mobile/my-orders'],
    enabled: !!user,
  });

  const activeOrders = useMemo(
    () =>
      (orders || []).filter(
        o =>
          o.status !== 'completed' &&
          o.status !== 'utford' &&
          o.status !== 'avslutad' &&
          o.status !== 'cancelled',
      ),
    [orders],
  );

  const voice = useVoiceCommands({ navigation: navAdapter, activeOrders, isOnline, queryClient });

  const isVisible = !!user && !!routeName && !ROUTE_BLOCKLIST.has(routeName);
  const isOnTab = !!routeName && TAB_ROUTES.has(routeName);
  const isOnOrderDetail = routeName === 'OrderDetail';

  let bottomOffset = insets.bottom + 24;
  if (isOnTab) {
    bottomOffset = (insets.bottom || 0) + 80;
  } else if (isOnOrderDetail) {
    bottomOffset = (insets.bottom || 0) + 150;
  }

  if (!isVisible) {
    return (
      <VoiceCommandOverlay
        voiceRecording={voice.voiceRecording}
        voiceProcessing={voice.voiceProcessing}
        voiceFeedback={voice.voiceFeedback}
        voiceOverlayVisible={voice.voiceOverlayVisible}
        voiceTranscript={voice.voiceTranscript}
        voiceError={voice.voiceError}
        offlineQuickActions={voice.offlineQuickActions}
        pulseAnim={voice.pulseAnim}
        overlayPulseAnim={voice.overlayPulseAnim}
        tabBarHeight={isOnTab ? 80 : 0}
        handleVoiceCommand={voice.handleVoiceCommand}
        stopVoiceRecording={voice.stopVoiceRecording}
        retryVoiceCommand={voice.retryVoiceCommand}
        executeVoiceAction={voice.executeVoiceAction}
        setVoiceOverlayVisible={voice.setVoiceOverlayVisible}
        setVoiceError={voice.setVoiceError}
        setOfflineQuickActions={voice.setOfflineQuickActions}
        silenceTimerRef={voice.silenceTimerRef}
        HELP_TEXT={voice.HELP_TEXT}
      />
    );
  }

  return (
    <>
      <View
        pointerEvents="box-none"
        style={[styles.voiceFab, { bottom: bottomOffset }]}
      >
        <Animated.View style={{ transform: [{ scale: voice.pulseAnim }] }}>
          <Pressable
            style={[
              styles.voiceFabButton,
              voice.voiceRecording ? styles.voiceFabButtonActive : null,
            ]}
            onPress={voice.handleVoiceCommand}
            accessibilityRole="button"
            accessibilityLabel="Röstkommando"
            testID="button-voice-fab"
          >
            {voice.voiceRecording ? (
              <Svg width={26} height={26} viewBox="0 0 24 24">
                <Path d="M6 6h12v12H6z" fill="#FFFFFF" />
              </Svg>
            ) : (
              <Svg width={26} height={26} viewBox="0 0 24 24">
                <Path
                  d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5zm6 6c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"
                  fill="#FFFFFF"
                />
              </Svg>
            )}
          </Pressable>
        </Animated.View>
      </View>

      <VoiceCommandOverlay
        voiceRecording={voice.voiceRecording}
        voiceProcessing={voice.voiceProcessing}
        voiceFeedback={voice.voiceFeedback}
        voiceOverlayVisible={voice.voiceOverlayVisible}
        voiceTranscript={voice.voiceTranscript}
        voiceError={voice.voiceError}
        offlineQuickActions={voice.offlineQuickActions}
        pulseAnim={voice.pulseAnim}
        overlayPulseAnim={voice.overlayPulseAnim}
        tabBarHeight={isOnTab ? 80 : 0}
        handleVoiceCommand={voice.handleVoiceCommand}
        stopVoiceRecording={voice.stopVoiceRecording}
        retryVoiceCommand={voice.retryVoiceCommand}
        executeVoiceAction={voice.executeVoiceAction}
        setVoiceOverlayVisible={voice.setVoiceOverlayVisible}
        setVoiceError={voice.setVoiceError}
        setOfflineQuickActions={voice.setOfflineQuickActions}
        silenceTimerRef={voice.silenceTimerRef}
        HELP_TEXT={voice.HELP_TEXT}
      />
    </>
  );
}
