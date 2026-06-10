import React from 'react';
import { View, Pressable, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ThemedText } from '../ThemedText';
import { Colors } from '../../constants/theme';
import { openMapNavigation } from '../../lib/navigation-links';
import { apiRequest } from '../../lib/query-client';
import { triggerNotification, triggerImpact, NotificationFeedbackType, ImpactFeedbackStyle } from '../../lib/haptics';
import { getNextStatus, getNextStatusLabel, getNextStatusIcon, isTerminalStatus } from '../../lib/orderStatus';
import { createHomeStyles } from '../../screens/HomeScreen.styles';
import { useThemedStyles } from '../../context/BrandingContext';
import type { Order, OrderStatus } from '../../types';
import type { DistanceResult } from '../../lib/travel-time';

interface NextOrderCardProps {
  nextOrder: Order | undefined;
  nextOrderDistance: DistanceResult | null | undefined;
  navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void };
  ordersLoading: boolean;
  activeOrdersLength: number;
}

export function NextOrderCard({ nextOrder, nextOrderDistance, navigation, ordersLoading, activeOrdersLength }: NextOrderCardProps) {
  const styles = useThemedStyles(createHomeStyles);
  const queryClient = useQueryClient();

  const statusMutation = useMutation({
    mutationFn: (params: { status: OrderStatus }) =>
      apiRequest('PATCH', `/api/mobile/orders/${nextOrder?.id}/status`, params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/summary'] });
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/time-summary'] });
      triggerNotification(NotificationFeedbackType.Success);
    },
    onError: () => {
      triggerNotification(NotificationFeedbackType.Error);
    },
  });

  if (ordersLoading || activeOrdersLength === 0 || !nextOrder) return null;

  const nextStatus = getNextStatus(nextOrder.status);
  const showAdvanceButton = !!nextStatus && !isTerminalStatus(nextOrder.status);

  return (
    <View>
      <Pressable
        style={styles.nextOrderButton}
        onPress={() => navigation.navigate('OrderDetail', { orderId: nextOrder.id })}
        testID="button-next-order"
      >
        <View style={styles.nextOrderLeft}>
          <View style={styles.nextOrderIconCircle}>
            <Feather name="arrow-right-circle" size={28} color={Colors.textInverse} />
          </View>
          <View style={{ flex: 1 }}>
            <ThemedText variant="subheading" color={Colors.textInverse}>
              Nästa uppdrag
            </ThemedText>
            <ThemedText variant="caption" color="rgba(255,255,255,0.8)">
              {nextOrder.customerName}
            </ThemedText>
            {nextOrder.address ? (
              <ThemedText variant="caption" color="rgba(255,255,255,0.6)" numberOfLines={1}>
                {nextOrder.address}
              </ThemedText>
            ) : null}
          </View>
        </View>
        <Feather name="chevron-right" size={24} color={Colors.textInverse} />
      </Pressable>

      {showAdvanceButton ? (
        <Pressable
          style={styles.quickAdvanceButton}
          onPress={() => {
            if (!nextStatus || statusMutation.isPending) return;
            triggerImpact(ImpactFeedbackStyle.Medium);
            statusMutation.mutate({ status: nextStatus });
          }}
          disabled={statusMutation.isPending}
          testID="button-quick-advance"
        >
          {statusMutation.isPending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Feather name={getNextStatusIcon(nextOrder.status) as any} size={20} color="#fff" />
          )}
          <ThemedText variant="body" color="#fff" style={{ fontFamily: 'Inter_600SemiBold', fontSize: 16 }}>
            {getNextStatusLabel(nextOrder.status)}
          </ThemedText>
        </Pressable>
      ) : null}

      {nextOrder.taskLatitude && nextOrder.taskLongitude ? (
        <View style={styles.nextOrderActions}>
          <Pressable
            style={styles.nextOrderNavButton}
            onPress={() => {
              const lat = nextOrder.taskLatitude;
              const lng = nextOrder.taskLongitude;
              if (lat && lng) {
                openMapNavigation(lat, lng, nextOrder.customerName || 'Destination');
              }
            }}
            testID="button-navigate-next"
          >
            <Feather name="navigation" size={14} color={Colors.primary} />
            <ThemedText variant="caption" color={Colors.primary}>Navigera</ThemedText>
          </Pressable>
          <View style={styles.nextOrderEta}>
            <Feather name="clock" size={12} color={Colors.textMuted} />
            <ThemedText variant="caption" color={Colors.textMuted}>
              {nextOrderDistance?.durationMin && nextOrderDistance.durationMin > 0
                ? `ca ${nextOrderDistance.durationMin} min (${nextOrderDistance.distanceKm} km)`
                : nextOrder.estimatedMinutes && nextOrder.estimatedMinutes > 0
                  ? `ca ${nextOrder.estimatedMinutes} min`
                  : 'Ej angiven'}
            </ThemedText>
          </View>
        </View>
      ) : null}
    </View>
  );
}
