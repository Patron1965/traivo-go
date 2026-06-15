import React from 'react';
import { View, Pressable, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ThemedText } from '../ThemedText';
import { Colors } from '../../constants/theme';
import { openMapNavigation } from '../../lib/navigation-links';
import { apiRequest } from '../../lib/query-client';
import { triggerNotification, triggerImpact, NotificationFeedbackType, ImpactFeedbackStyle } from '../../lib/haptics';
import { createHomeStyles } from '../../screens/HomeScreen.styles';
import { useThemedStyles } from '../../context/BrandingContext';
import type { NextStep } from '../../lib/nextStep';
import type { OrderStatus } from '../../types';
import type { DistanceResult } from '../../lib/travel-time';

interface NextStepCardProps {
  nextStep: NextStep;
  nextOrderDistance: DistanceResult | null | undefined;
  navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void };
  ordersLoading: boolean;
}

export function NextStepCard({ nextStep, nextOrderDistance, navigation, ordersLoading }: NextStepCardProps) {
  const styles = useThemedStyles(createHomeStyles);
  const queryClient = useQueryClient();
  const order = nextStep.order;

  const statusMutation = useMutation({
    mutationFn: (params: { status: OrderStatus }) =>
      apiRequest('PATCH', `/api/mobile/orders/${order?.id}/status`, params),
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

  if (ordersLoading) return null;

  // Idle (no orders) and done (all complete) states — calm, non-actionable card.
  if (nextStep.state !== 'action' || !order) {
    const isDone = nextStep.state === 'done';
    return (
      <View style={styles.nextStepStateCard} testID="card-next-step-state">
        <View style={[styles.nextStepStateIcon, { backgroundColor: isDone ? Colors.successLight : Colors.infoLight }]}>
          <Feather name={nextStep.primaryIcon as any} size={26} color={isDone ? Colors.success : Colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <ThemedText variant="subheading">{nextStep.title}</ThemedText>
          <ThemedText variant="caption" color={Colors.textSecondary}>{nextStep.subtitle}</ThemedText>
        </View>
        {nextStep.progress.total > 0 ? (
          <View style={styles.nextStepProgressPillAlt}>
            <ThemedText variant="caption" color={Colors.primary} style={styles.nextStepProgressPillText}>
              {nextStep.progress.text}
            </ThemedText>
          </View>
        ) : null}
      </View>
    );
  }

  const progress = nextStep.progress;
  const showEta = !!nextStep.navCoords;

  function handlePrimary() {
    if (!order) return;
    if (nextStep.primaryAction === 'advance' && nextStep.advanceStatus) {
      if (statusMutation.isPending) return;
      triggerImpact(ImpactFeedbackStyle.Medium);
      statusMutation.mutate({ status: nextStep.advanceStatus });
    } else {
      triggerImpact(ImpactFeedbackStyle.Light);
      navigation.navigate('OrderDetail', { orderId: order.id });
    }
  }

  return (
    <View style={styles.nextStepCard} testID="card-next-step">
      <View style={styles.nextStepHeaderRow}>
        <ThemedText variant="caption" color="rgba(255,255,255,0.7)" style={styles.nextStepEyebrow}>
          NÄSTA STEG
        </ThemedText>
        <View style={styles.nextStepProgressPill}>
          <ThemedText variant="caption" color={Colors.textInverse} style={styles.nextStepProgressPillText}>
            {progress.text}
          </ThemedText>
        </View>
      </View>

      <View style={styles.nextStepProgressTrack}>
        <View style={[styles.nextStepProgressTrackFill, { width: `${Math.round(progress.ratio * 100)}%` }]} />
      </View>

      <Pressable
        onPress={() => navigation.navigate('OrderDetail', { orderId: order.id })}
        testID="button-next-step-open"
      >
        <ThemedText variant="heading" color={Colors.textInverse} style={styles.nextStepTitle}>
          {nextStep.title}
        </ThemedText>
        <ThemedText variant="subheading" color={Colors.textInverse} numberOfLines={1}>
          {order.customerName}
        </ThemedText>
        {order.address ? (
          <View style={styles.nextStepMetaRow}>
            <Feather name="map-pin" size={13} color="rgba(255,255,255,0.7)" />
            <ThemedText variant="caption" color="rgba(255,255,255,0.7)" numberOfLines={1} style={{ flex: 1 }}>
              {order.address}{order.city ? `, ${order.city}` : ''}
            </ThemedText>
          </View>
        ) : null}
        <View style={styles.nextStepMetaRow}>
          {order.scheduledTimeStart ? (
            <>
              <Feather name="clock" size={13} color="rgba(255,255,255,0.7)" />
              <ThemedText variant="caption" color="rgba(255,255,255,0.7)">
                {order.scheduledTimeStart}{order.scheduledTimeEnd ? `–${order.scheduledTimeEnd}` : ''}
              </ThemedText>
            </>
          ) : null}
          {showEta ? (
            <>
              <Feather name="navigation" size={13} color="rgba(255,255,255,0.7)" style={{ marginLeft: order.scheduledTimeStart ? 10 : 0 }} />
              <ThemedText variant="caption" color="rgba(255,255,255,0.7)">
                {nextOrderDistance?.durationMin && nextOrderDistance.durationMin > 0
                  ? `ca ${nextOrderDistance.durationMin} min (${nextOrderDistance.distanceKm} km)`
                  : order.estimatedMinutes && order.estimatedMinutes > 0
                    ? `ca ${order.estimatedMinutes} min`
                    : 'Restid ej angiven'}
              </ThemedText>
            </>
          ) : null}
        </View>
      </Pressable>

      {nextStep.locked ? (
        <View style={styles.nextStepLockNote}>
          <Feather name="lock" size={13} color="rgba(255,255,255,0.85)" />
          <ThemedText variant="caption" color="rgba(255,255,255,0.85)">
            Låst — väntar på att föregående uppdrag slutförs
          </ThemedText>
        </View>
      ) : null}

      <Pressable
        style={[styles.nextStepPrimaryBtn, statusMutation.isPending ? { opacity: 0.7 } : null]}
        onPress={handlePrimary}
        disabled={statusMutation.isPending}
        testID="button-next-step-primary"
      >
        {statusMutation.isPending ? (
          <ActivityIndicator size="small" color={Colors.textInverse} />
        ) : (
          <Feather name={nextStep.primaryIcon as any} size={20} color={Colors.textInverse} />
        )}
        <ThemedText variant="body" color={Colors.textInverse} style={styles.nextStepPrimaryBtnText}>
          {nextStep.primaryLabel}
        </ThemedText>
      </Pressable>

      <View style={styles.nextStepSecondaryRow}>
        {nextStep.navCoords ? (
          <Pressable
            style={styles.nextStepSecondaryBtn}
            onPress={() => {
              if (nextStep.navCoords) {
                openMapNavigation(nextStep.navCoords.lat, nextStep.navCoords.lng, order.customerName || 'Destination');
              }
            }}
            testID="button-next-step-navigate"
          >
            <Feather name="navigation" size={15} color={Colors.textInverse} />
            <ThemedText variant="caption" color={Colors.textInverse} style={styles.nextStepSecondaryBtnText}>
              Navigera
            </ThemedText>
          </Pressable>
        ) : null}
        <Pressable
          style={styles.nextStepSecondaryBtn}
          onPress={() => navigation.navigate('OrderDetail', { orderId: order.id })}
          testID="button-next-step-detail"
        >
          <Feather name="list" size={15} color={Colors.textInverse} />
          <ThemedText variant="caption" color={Colors.textInverse} style={styles.nextStepSecondaryBtnText}>
            Öppna uppdrag
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}
