import React, { useState, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { navigationRef, navigate, getRootState } from '../lib/navigation';
import { Colors, Shadows, Spacing } from '../constants/theme';
import { CameraContextModal, type PhotoContext } from './CameraContextModal';
import type { Order } from '../types';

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

function CameraIcon() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24">
      <Path
        d="M9 2L7.17 4H4C2.9 4 2 4.9 2 6v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9z"
        fill="#FFFFFF"
      />
      <Circle cx="12" cy="12" r="3.5" fill={Colors.secondary} />
      <Circle cx="12" cy="12" r="2" fill="#FFFFFF" />
    </Svg>
  );
}

export function CameraFab() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const routeName = useCurrentRouteName();
  const [modalVisible, setModalVisible] = useState(false);

  const { data: orders } = useQuery<Order[]>({
    queryKey: ['/api/mobile/my-orders'],
    enabled: !!user,
  });

  const nextOrder = (orders || []).find(
    o =>
      o.status !== 'completed' &&
      o.status !== 'utford' &&
      o.status !== 'avslutad' &&
      o.status !== 'cancelled',
  );

  const isOnHomeTab = routeName === 'HomeTab';

  if (!user || !isOnHomeTab || !nextOrder) return null;

  const bottomOffset = (insets.bottom || 0) + 80;

  function handleContextSelect(ctx: PhotoContext) {
    setModalVisible(false);
    if (!nextOrder) return;

    if (ctx.type === 'documentation') {
      navigate('CameraCapture', {
        orderId: nextOrder.id,
        contextType: 'documentation',
        contextLabel: 'Dokumentation',
      });
    } else if (ctx.type === 'inspection') {
      navigate('Inspection', {
        orderId: nextOrder.id,
        focusCategory: ctx.categoryKey,
        focusSlot: ctx.photoSlot,
        focusLabel: ctx.categoryLabel,
      });
    } else if (ctx.type === 'deviation') {
      navigate('ReportDeviation', {
        orderId: nextOrder.id,
        prefilledCategory: ctx.categoryKey,
      });
    }
  }

  return (
    <>
      <View style={[styles.fab, { bottom: bottomOffset }]}>
        <Pressable
          style={styles.fabButton}
          onPress={() => setModalVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Ta foto för aktuellt uppdrag"
          testID="button-camera-fab"
        >
          <CameraIcon />
        </Pressable>
      </View>

      <CameraContextModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSelect={handleContextSelect}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    left: Spacing.md,
    zIndex: 200,
  },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.md,
  },
});
