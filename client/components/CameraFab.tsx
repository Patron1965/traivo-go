import React, { useState, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { navigationRef, navigate, getRootState } from '../lib/navigation';
import { Colors, Shadows, Spacing } from '../constants/theme';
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

export function CameraFab() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const routeName = useCurrentRouteName();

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
  const isOnTab = !!routeName && TAB_ROUTES.has(routeName);

  if (!user || !isOnHomeTab || !nextOrder) return null;

  const bottomOffset = (insets.bottom || 0) + 80;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.fab, { bottom: bottomOffset }]}
    >
      <Pressable
        style={styles.fabButton}
        onPress={() => navigate('CameraCapture', { orderId: nextOrder.id })}
        accessibilityRole="button"
        accessibilityLabel="Ta foto för aktuellt uppdrag"
        testID="button-camera-fab"
      >
        <MaterialIcons name="photo-camera" size={28} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    left: Spacing.md,
    zIndex: 100,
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
