import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { View, ScrollView, Pressable, StyleSheet, RefreshControl, ActivityIndicator, Animated as RNAnimated, Text, Modal, TextInput } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { FlashList } from '@shopify/flash-list';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withDelay,
  withSequence,
  runOnJS,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { triggerNotification, triggerImpact, NotificationFeedbackType, ImpactFeedbackStyle } from '../lib/haptics';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { StatusBadge } from '../components/StatusBadge';
import { Colors, Spacing, BorderRadius } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { apiRequest } from '../lib/query-client';
import { estimateTravelMinutes, formatTravelTime } from '../lib/travel-time';
import { formatDuration } from '../lib/format';
import { useGpsTracking } from '../hooks/useGpsTracking';
import { useDeviceType } from '../hooks/useDeviceType';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { OrderDetailScreen } from './OrderDetailScreen';
import { useAuth } from '../context/AuthContext';
import { useUrgentJob } from '../context/UrgentJobContext';
import type { Order, OrderStatus } from '../types';
import { getNextStatus, getNextStatusLabel } from '../lib/orderStatus';
import { getDayProgress, getCurrentOrderId } from '../lib/nextStep';
import { getJobActions } from '../components/JobActionBar';

function getStatusProgress(status: OrderStatus): number {
  const map: Record<string, number> = {
    ny: 0, planned: 0, skapad: 0, planerad: 0.1,
    dispatched: 0.2, en_route: 0.3, planerad_pre: 0.15, planerad_resurs: 0.25, planerad_las: 0.35,
    on_site: 0.5, paborjad: 0.5,
    in_progress: 0.75,
    completed: 1, utford: 1, avslutad: 1, fakturerad: 1,
    failed: 0, cancelled: 0, impossible: 0,
  };
  return map[status] ?? 0;
}

function PulsingSwipeHint({ label }: { label: string }) {
  const styles = useThemedStyles(createOrdersStyles);
  const reducedMotion = useReducedMotion();
  const pulseAnim = useRef(new RNAnimated.Value(1)).current;

  useEffect(() => {
    // Decorative swipe affordance — keep it fully visible but static when
    // reduced motion is requested.
    if (reducedMotion) {
      pulseAnim.setValue(1);
      return;
    }
    const anim = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(pulseAnim, { toValue: 0.4, duration: 1200, useNativeDriver: true }),
        RNAnimated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [reducedMotion]);

  return (
    <RNAnimated.View style={[styles.swipeHintAnimated, { opacity: pulseAnim }]}>
      <Feather name="chevrons-right" size={12} color={Colors.secondary} />
      <ThemedText variant="caption" color={Colors.secondary} style={styles.swipeHintLabel}>
        {label}
      </ThemedText>
    </RNAnimated.View>
  );
}

function TimelineSeparator() {
  const styles = useThemedStyles(createOrdersStyles);
  return (
    <View style={styles.timelineSeparator}>
      <View style={styles.timelineLine} />
    </View>
  );
}

const SWIPE_THRESHOLD = 60;
const ACTION_WIDTH = 100;

function getStatusBorderColor(status: OrderStatus): string {
  switch (status) {
    case 'ny': return Colors.statusNy;
    case 'planerad': return Colors.statusPlanerad;
    case 'planerad_resurs': return Colors.statusPlaneradResurs;
    case 'paborjad': return Colors.statusPaborjad;
    case 'avslutad': return Colors.statusAvslutad;
    case 'planned': return Colors.statusPlanned;
    case 'dispatched': return Colors.statusDispatched;
    case 'en_route': return Colors.statusEnRoute;
    case 'on_site': return Colors.statusOnSite;
    case 'in_progress': return Colors.statusInProgress;
    case 'completed': return Colors.statusCompleted;
    case 'failed': return Colors.statusFailed;
    case 'cancelled': return Colors.statusCancelled;
    default: return Colors.statusPlanned;
  }
}

function isFinishedOrder(status: OrderStatus): boolean {
  return ['completed', 'utford', 'avslutad', 'fakturerad', 'impossible', 'failed'].includes(status);
}

function canSwipe(order: Order): boolean {
  const terminalStatuses: OrderStatus[] = ['completed', 'failed', 'cancelled', 'utford', 'avslutad', 'fakturerad', 'impossible'];
  if (terminalStatuses.includes(order.status)) return false;
  if (order.isLocked) return false;
  return true;
}

const CONFLICT_FINISHED_STATUSES: OrderStatus[] = ['utford', 'completed', 'avslutad', 'fakturerad', 'cancelled', 'failed', 'impossible'];
const CONFLICT_ACTIVE_STATUSES: OrderStatus[] = ['dispatched', 'en_route', 'in_progress', 'on_site', 'paborjad'];

function getOrderTimeWindowMs(order: Order): [number, number] | null {
  let start: number | null = null;
  let end: number | null = null;
  if (order.scheduledStart) {
    start = new Date(order.scheduledStart).getTime();
  } else if (order.scheduledDate && (order.scheduledTimeStart || order.scheduledStartTime)) {
    const t = order.scheduledTimeStart || order.scheduledStartTime;
    start = new Date(`${order.scheduledDate}T${t}`).getTime();
  }
  if (order.scheduledEnd) {
    end = new Date(order.scheduledEnd).getTime();
  } else if (order.scheduledDate && (order.scheduledTimeEnd || order.scheduledEndTime)) {
    const t = order.scheduledTimeEnd || order.scheduledEndTime;
    end = new Date(`${order.scheduledDate}T${t}`).getTime();
  } else if (start && order.estimatedDuration && order.estimatedDuration > 0) {
    end = start + order.estimatedDuration * 60 * 1000;
  }
  if (!start || !end || end <= start) return null;
  return [start, end];
}

function formatTimeMs(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

interface ConflictInfo {
  orderNumber: string;
  timeRange: string;
  severity: 'warning' | 'danger';
}

/**
 * Pressable with a pointer-hover affordance. onHoverIn/onHoverOut only fire for a
 * real pointer (web/trackpad), so on touch devices `hoverStyle` is never applied
 * and behaviour is identical to a plain Pressable. Tablet-toolbar use only.
 */
function HoverPressable({
  hoverStyle,
  style,
  children,
  ...rest
}: React.ComponentProps<typeof Pressable> & { hoverStyle?: any }) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      {...rest}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[style as any, hovered ? hoverStyle : null]}
    >
      {children}
    </Pressable>
  );
}

function SwipeableOrderCard({
  order,
  onPress,
  onAdvance,
  onDeviation,
  travelTime,
  isFirstSwipeable,
  isEscalatedUrgent,
  conflictInfo,
  seq,
  isCurrent,
  isSelected,
  selectMode,
  isChecked,
  navigation,
}: {
  order: Order;
  onPress: () => void;
  onAdvance: (orderId: number | string, nextStatus: OrderStatus) => void;
  onDeviation: (orderId: number | string) => void;
  travelTime?: string | null;
  isFirstSwipeable?: boolean;
  isEscalatedUrgent?: boolean;
  conflictInfo?: ConflictInfo;
  seq?: number;
  isCurrent?: boolean;
  isSelected?: boolean;
  selectMode?: boolean;
  isChecked?: boolean;
  navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void };
}) {
  const styles = useThemedStyles(createOrdersStyles);
  const translateX = useSharedValue(0);
  const [hovered, setHovered] = useState(false);
  const swipeable = canSwipe(order) && !selectMode;
  const nextStatus = getNextStatus(order.status);

  const completedSteps = order.subSteps ? order.subSteps.filter(s => s.completed).length : 0;
  const totalSteps = order.subSteps ? order.subSteps.length : 0;
  const stepProgress = totalSteps > 0 ? completedSteps / totalSteps : 0;
  const [showLongPressModal, setShowLongPressModal] = useState(false);

  const handleLongPress = useCallback(() => {
    triggerImpact(ImpactFeedbackStyle.Heavy);
    setShowLongPressModal(true);
  }, []);

  const handleAdvance = useCallback(() => {
    if (nextStatus) {
      triggerNotification(NotificationFeedbackType.Success);
      onAdvance(order.id, nextStatus);
    }
  }, [nextStatus, order.id, onAdvance]);

  const handleDeviation = useCallback(() => {
    triggerImpact(ImpactFeedbackStyle.Medium);
    onDeviation(order.id);
  }, [order.id, onDeviation]);

  const triggerHaptic = useCallback(() => {
    triggerImpact(ImpactFeedbackStyle.Light);
  }, []);

  const pan = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .enabled(swipeable)
    .onUpdate((e) => {
      const clampedX = Math.max(-ACTION_WIDTH, Math.min(ACTION_WIDTH, e.translationX));
      translateX.value = clampedX;
    })
    .onEnd((e) => {
      if (e.translationX > SWIPE_THRESHOLD && nextStatus) {
        translateX.value = withSequence(
          withTiming(ACTION_WIDTH, { duration: 150 }),
          withDelay(100, withTiming(0, { duration: 250 }))
        );
        runOnJS(handleAdvance)();
      } else if (e.translationX < -SWIPE_THRESHOLD) {
        translateX.value = withSequence(
          withTiming(-ACTION_WIDTH, { duration: 150 }),
          withDelay(100, withTiming(0, { duration: 250 }))
        );
        runOnJS(handleDeviation)();
      } else {
        translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
      }
    });

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const rightActionStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD * 0.5, SWIPE_THRESHOLD],
      [0, 0.5, 1],
      Extrapolation.CLAMP,
    );
    const scale = interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD],
      [0.5, 1],
      Extrapolation.CLAMP,
    );
    return { opacity, transform: [{ scale }] };
  });

  const leftActionStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [0, -SWIPE_THRESHOLD * 0.5, -SWIPE_THRESHOLD],
      [0, 0.5, 1],
      Extrapolation.CLAMP,
    );
    const scale = interpolate(
      translateX.value,
      [0, -SWIPE_THRESHOLD],
      [0.5, 1],
      Extrapolation.CLAMP,
    );
    return { opacity, transform: [{ scale }] };
  });

  return (
    <View style={styles.orderPressable} testID={`card-order-${order.id}`}>
      {selectMode ? (
        <View style={styles.selectCheckbox} pointerEvents="none">
          <Feather
            name={isChecked ? 'check-circle' : 'circle'}
            size={24}
            color={isChecked ? Colors.primary : Colors.textMuted}
          />
        </View>
      ) : null}
      {swipeable ? (
        <>
          <View style={styles.swipeActionsContainer}>
            {nextStatus ? (
              <Animated.View style={[styles.swipeActionRight, rightActionStyle]}>
                <Feather name="play" size={20} color={Colors.textInverse} />
                <ThemedText variant="caption" color={Colors.textInverse} style={styles.swipeActionText}>
                  {getNextStatusLabel(order.status)}
                </ThemedText>
              </Animated.View>
            ) : null}
            <Animated.View style={[styles.swipeActionLeft, leftActionStyle]}>
              <Feather name="alert-triangle" size={20} color={Colors.textInverse} />
              <ThemedText variant="caption" color={Colors.textInverse} style={styles.swipeActionText}>
                Avvikelse
              </ThemedText>
            </Animated.View>
          </View>

          <GestureDetector gesture={pan}>
            <Animated.View style={cardAnimatedStyle}>
              <Pressable
                onPress={onPress}
                onLongPress={handleLongPress}
                delayLongPress={400}
                onHoverIn={() => setHovered(true)}
                onHoverOut={() => setHovered(false)}
              >
                <OrderCardContent
                  order={order}
                  completedSteps={completedSteps}
                  totalSteps={totalSteps}
                  stepProgress={stepProgress}
                  travelTime={travelTime}
                  isFirstSwipeable={isFirstSwipeable}
                  isEscalatedUrgent={isEscalatedUrgent}
                  conflictInfo={conflictInfo}
                  seq={seq}
                  isCurrent={isCurrent}
                  isSelected={isSelected}
                  isHovered={hovered}
                />
              </Pressable>
            </Animated.View>
          </GestureDetector>
        </>
      ) : (
        <Pressable
          onPress={onPress}
          onLongPress={handleLongPress}
          delayLongPress={400}
          onHoverIn={() => setHovered(true)}
          onHoverOut={() => setHovered(false)}
        >
          <OrderCardContent
            order={order}
            completedSteps={completedSteps}
            totalSteps={totalSteps}
            stepProgress={stepProgress}
            travelTime={travelTime}
            isFirstSwipeable={false}
            isEscalatedUrgent={isEscalatedUrgent}
            conflictInfo={conflictInfo}
            seq={seq}
            isCurrent={isCurrent}
            isSelected={isSelected}
            isHovered={hovered}
          />
        </Pressable>
      )}

      <Modal visible={showLongPressModal} transparent animationType="fade" onRequestClose={() => setShowLongPressModal(false)}>
        <Pressable style={longPressStyles.overlay} onPress={() => setShowLongPressModal(false)}>
          <Pressable style={longPressStyles.sheet} onPress={e => e.stopPropagation()}>
            <ThemedText variant="label" style={longPressStyles.sheetTitle}>
              {order.orderNumber}
            </ThemedText>
            <Pressable style={longPressStyles.action} onPress={() => { setShowLongPressModal(false); onPress(); }} testID="lp-open">
              <Feather name="external-link" size={18} color={Colors.primary} />
              <ThemedText variant="body">Öppna uppdrag</ThemedText>
            </Pressable>
            {nextStatus ? (
              <Pressable style={longPressStyles.action} onPress={() => { setShowLongPressModal(false); onAdvance(order.id, nextStatus); }} testID="lp-advance">
                <Feather name="play" size={18} color={Colors.success} />
                <ThemedText variant="body">Framsteg → {getNextStatusLabel(order.status)}</ThemedText>
              </Pressable>
            ) : null}
            {getJobActions(order, navigation).map(action => (
              <Pressable
                key={action.key}
                style={longPressStyles.action}
                onPress={() => { setShowLongPressModal(false); action.onPress(); }}
                testID={`lp-action-${action.key}`}
              >
                <Feather name={action.icon as any} size={18} color={action.color} />
                <ThemedText variant="body">{action.label}</ThemedText>
              </Pressable>
            ))}
            <Pressable style={[longPressStyles.action, longPressStyles.cancelAction]} onPress={() => setShowLongPressModal(false)} testID="lp-cancel">
              <ThemedText variant="body" color={Colors.textMuted}>Avbryt</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const longPressStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: 2,
  },
  sheetTitle: {
    textAlign: 'center',
    marginBottom: Spacing.sm,
    color: Colors.textSecondary,
    fontSize: 13,
    letterSpacing: 0.5,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  cancelAction: {
    justifyContent: 'center',
    borderBottomWidth: 0,
    marginTop: Spacing.xs,
  },
});

function OrderCardContent({
  order,
  completedSteps,
  totalSteps,
  stepProgress,
  travelTime,
  isFirstSwipeable,
  isEscalatedUrgent,
  conflictInfo,
  seq,
  isCurrent,
  isSelected,
  isHovered,
}: {
  order: Order;
  completedSteps: number;
  totalSteps: number;
  stepProgress: number;
  travelTime?: string | null;
  isFirstSwipeable?: boolean;
  isEscalatedUrgent?: boolean;
  conflictInfo?: ConflictInfo;
  seq?: number;
  isCurrent?: boolean;
  isSelected?: boolean;
  isHovered?: boolean;
}) {
  const styles = useThemedStyles(createOrdersStyles);
  const finished = isFinishedOrder(order.status);
  const terminalStatuses: OrderStatus[] = ['failed', 'cancelled', 'impossible'];
  const showProgress = !terminalStatuses.includes(order.status);
  const effectiveProgress = totalSteps > 0 ? stepProgress : getStatusProgress(order.status);
  const progressLabel = totalSteps > 0 ? `${completedSteps}/${totalSteps}` : null;
  const swipeable = canSwipe({ status: order.status, isLocked: order.isLocked } as Order);

  const dependencyText = (() => {
    if (!order.dependencies || order.dependencies.length === 0) return null;
    if (order.isLocked) {
      const dep = order.dependencies[0];
      return dep?.dependsOnOrderNumber ? `Väntar på ${dep.dependsOnOrderNumber}` : 'Väntar på föregående';
    }
    return `Beroende: ${order.dependencies[0]?.dependsOnOrderNumber || 'annat uppdrag'}`;
  })();

  const restrictionText = (() => {
    if (!order.timeRestrictions) return null;
    const active = order.timeRestrictions.filter(r => r.isActive);
    if (active.length === 0) return null;
    const r = active[0];
    if (r.startTime && r.endTime) return `${r.startTime}-${r.endTime}`;
    if (r.endTime) return `Före ${r.endTime}`;
    if (r.startTime) return `Efter ${r.startTime}`;
    return r.description || 'Tidsbegränsning';
  })();

  return (
    <Card style={[styles.orderCard, order.isLocked ? styles.lockedCard : null, finished ? styles.finishedCard : null, isCurrent && !finished ? styles.currentCard : null, conflictInfo ? { borderWidth: 2, borderColor: conflictInfo.severity === 'danger' ? Colors.danger : Colors.warning } : null, isSelected ? styles.selectedCard : null, isHovered ? styles.cardHover : null]}>
      <View style={[styles.statusStripe, { backgroundColor: order.isOfflineOnly ? Colors.warning : getStatusBorderColor(order.status) }]} />
      {finished ? (
        <View style={styles.finishedCheckOverlay}>
          <View style={styles.finishedCheckCircle}>
            <Feather name="check" size={18} color="#fff" />
          </View>
        </View>
      ) : null}
      <View style={[styles.orderInner, finished ? styles.finishedInner : null]}>
        <View style={styles.orderRow}>
          <View style={styles.timeColumn}>
            <ThemedText variant="subheading" color={finished ? Colors.textMuted : Colors.primary}>
              {order.scheduledTimeStart || '--:--'}
            </ThemedText>
            <View style={styles.durationRow}>
              <Feather name="briefcase" size={9} color={finished ? Colors.textMuted : Colors.textSecondary} />
              <ThemedText variant="caption" color={finished ? Colors.textMuted : Colors.textSecondary} style={styles.durationText}>
                {formatDuration(order.estimatedDuration)}
              </ThemedText>
            </View>
            {order.isLocked ? (
              <Feather name="lock" size={14} color={Colors.danger} style={styles.lockIcon} />
            ) : null}
          </View>
          <View style={styles.orderContent}>
            <View style={styles.orderTopRow}>
              <View style={styles.orderNumberWithCodes}>
                {seq != null ? (
                  <View style={[styles.seqBadge, isCurrent && !finished ? styles.seqBadgeCurrent : null, finished ? styles.seqBadgeFinished : null]}>
                    <ThemedText variant="caption" style={[styles.seqBadgeText, isCurrent && !finished ? styles.seqBadgeTextCurrent : null]}>
                      {seq}
                    </ThemedText>
                  </View>
                ) : null}
                <ThemedText variant="label" color={finished ? Colors.textMuted : undefined}>{order.orderNumber}</ThemedText>
                {isCurrent && !finished ? (
                  <View style={styles.onTurTag}>
                    <Feather name="play" size={9} color={Colors.textInverse} />
                    <ThemedText variant="caption" color={Colors.textInverse} style={styles.onTurTagText}>PÅ TUR</ThemedText>
                  </View>
                ) : null}
                {order.executionCodes && order.executionCodes.length > 0 ? (
                  <View style={styles.execCodesRow}>
                    {order.executionCodes.map(ec => (
                      <View key={ec.id} style={styles.execCodeBadge}>
                        <ThemedText variant="caption" color={Colors.primaryLight} style={styles.execCodeText}>
                          {ec.code}
                        </ThemedText>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
              <StatusBadge status={order.status} size="sm" />
            </View>
            <ThemedText variant="subheading" numberOfLines={2} color={finished ? Colors.textMuted : undefined}>
              {order.customerName}
            </ThemedText>
            <View style={styles.addressRow}>
              <Feather name="map-pin" size={12} color={finished ? Colors.textMuted : Colors.textSecondary} />
              <ThemedText variant="caption" numberOfLines={1} style={{ flex: 1 }} color={finished ? Colors.textMuted : undefined}>
                {order.address}, {order.city}
              </ThemedText>
              {travelTime ? (
                <View style={styles.travelBadge}>
                  <Feather name="truck" size={9} color={Colors.primary} />
                  <ThemedText variant="caption" color={Colors.primary} style={styles.travelText}>
                    {travelTime} dit
                  </ThemedText>
                </View>
              ) : null}
            </View>
            <ThemedText variant="caption" numberOfLines={2} color={Colors.textMuted}>
              {order.description}
            </ThemedText>

            {showProgress ? (
              <View style={styles.progressSection}>
                <View style={styles.progressBarBg}>
                  <View style={[styles.progressBarFill, { width: `${effectiveProgress * 100}%` }]} />
                </View>
                {progressLabel ? (
                  <ThemedText variant="caption" color={Colors.secondary} style={styles.progressText}>
                    {progressLabel}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}

            <View style={styles.badgeRow}>
              {order.isPreTask ? (
                <View style={styles.preTaskTag} testID={`badge-pretask-${order.id}`}>
                  <Feather name="corner-up-right" size={10} color={Colors.secondary} />
                  <ThemedText variant="caption" color={Colors.secondary} style={styles.tagText}>
                    FÖRUPPGIFT
                  </ThemedText>
                </View>
              ) : null}

              {isEscalatedUrgent ? (
                <View style={styles.escalatedTag}>
                  <Feather name="alert-triangle" size={10} color="#FFFFFF" />
                  <ThemedText variant="caption" color="#FFFFFF" style={styles.tagText}>
                    ESKALERAT
                  </ThemedText>
                </View>
              ) : order.priority === 'urgent' ? (
                <View style={styles.urgentTag}>
                  <Feather name="alert-circle" size={10} color={Colors.danger} />
                  <ThemedText variant="caption" color={Colors.danger} style={styles.tagText}>
                    BRÅDSKANDE
                  </ThemedText>
                </View>
              ) : null}

              {dependencyText ? (
                <View style={styles.dependencyTag}>
                  <Feather name={order.isLocked ? 'lock' : 'link'} size={10} color={Colors.info} />
                  <ThemedText variant="caption" color={Colors.info} style={styles.tagText}>
                    {dependencyText}
                  </ThemedText>
                </View>
              ) : null}

              {restrictionText ? (
                <View style={styles.restrictionTag}>
                  <Feather name="clock" size={10} color={Colors.warning} />
                  <ThemedText variant="caption" color={Colors.warning} style={styles.tagText}>
                    {restrictionText}
                  </ThemedText>
                </View>
              ) : null}

              {conflictInfo ? (
                <View style={[styles.dependencyTag, { backgroundColor: conflictInfo.severity === 'danger' ? Colors.dangerLight : Colors.warningLight }]}>
                  <Feather name="alert-triangle" size={10} color={conflictInfo.severity === 'danger' ? Colors.danger : Colors.warning} />
                  <ThemedText variant="caption" color={conflictInfo.severity === 'danger' ? Colors.danger : Colors.warning} style={styles.tagText} numberOfLines={1}>
                    {`Krockar med ${conflictInfo.orderNumber} ${conflictInfo.timeRange}`}
                  </ThemedText>
                </View>
              ) : null}

              {swipeable && isFirstSwipeable ? (
                <PulsingSwipeHint label={`Svep: ${getNextStatusLabel(order.status)}`} />
              ) : swipeable ? (
                <View style={styles.swipeHintSmall}>
                  <Feather name="chevrons-right" size={10} color={Colors.textMuted} />
                </View>
              ) : null}
            </View>
          </View>
          <Feather name="chevron-right" size={20} color={finished ? Colors.textMuted : Colors.textSecondary} />
        </View>
      </View>
    </Card>
  );
}

interface RouteLeg {
  distance: number;
  duration: number;
  durationWithoutTraffic?: number;
}

interface RouteData {
  waypoints: { location: [number, number]; waypointIndex: number }[];
  trips: { distance: number; duration: number; durationWithoutTraffic?: number; legs?: RouteLeg[] }[];
  fallback?: boolean;
}

function formatDateLabel(dateStr: string): string {
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  if (dateStr === today) return 'Idag';
  if (dateStr === yesterday) return 'Igår';
  const d = new Date(dateStr + 'T12:00:00');
  const weekday = d.toLocaleDateString('sv-SE', { weekday: 'short' });
  const day = d.getDate();
  const month = d.toLocaleDateString('sv-SE', { month: 'short' });
  return `${weekday} ${day} ${month}`;
}

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export function OrdersScreen({ navigation }: any) {
  const styles = useThemedStyles(createOrdersStyles);
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const queryClient = useQueryClient();
  const { isTabletLandscape } = useDeviceType();
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  // Master-detail selection — only used in tablet landscape; on phone the card
  // press navigates to the OrderDetail stack screen instead (see handleOpenOrder).
  const [selectedOrderId, setSelectedOrderId] = useState<number | string | null>(null);
  // Tablet-only toolbar state (search/filter/sort + multi-select). The phone
  // path never reads these, so the phone list stays byte-identical.
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'alla' | 'aktiva' | 'klara'>('alla');
  const [sortBy, setSortBy] = useState<'tid' | 'avstand' | 'prioritet'>('tid');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const searchInputRef = useRef<TextInput>(null);
  const { currentPosition } = useGpsTracking();
  const { startPosition } = useAuth();
  const { activeJob, incomingJob } = useUrgentJob();
  const escalatedOrderId = activeJob?.orderId || incomingJob?.orderId || null;
  const todayStr = new Date().toISOString().split('T')[0];
  const isToday = selectedDate === todayStr;
  const maxDate = shiftDate(todayStr, 7);
  const isAtMax = selectedDate >= maxDate;

  const { data: orders, isLoading, refetch } = useQuery<Order[]>({
    queryKey: ['/api/mobile/my-orders', selectedDate],
    queryFn: () => apiRequest('GET', `/api/mobile/my-orders?date=${selectedDate}`),
  });

  const routeOrigin = useMemo(() => {
    if (startPosition) return startPosition;
    if (currentPosition?.latitude && currentPosition?.longitude) return currentPosition;
    return null;
  }, [startPosition, currentPosition?.latitude, currentPosition?.longitude]);

  const activeOrders = useMemo(
    () => (orders?.filter(o => o.status !== 'cancelled') || []).sort((a, b) => {
      if (a.scheduledStartTime && b.scheduledStartTime) {
        return a.scheduledStartTime.localeCompare(b.scheduledStartTime);
      }
      return a.sortOrder - b.sortOrder;
    }),
    [orders]
  );

  const coordsParam = useMemo(() => {
    if (activeOrders.length === 0) return null;
    const parts: string[] = [];
    if (routeOrigin?.latitude && routeOrigin?.longitude) {
      parts.push(`${routeOrigin.longitude},${routeOrigin.latitude}`);
    }
    activeOrders.forEach(o => {
      if (o.latitude && o.longitude && o.latitude !== 0 && o.longitude !== 0) {
        parts.push(`${o.longitude},${o.latitude}`);
      }
    });
    if (parts.length < 2) return null;
    return parts.join(';');
  }, [activeOrders, routeOrigin]);

  const { data: routeData } = useQuery<RouteData>({
    queryKey: ['/api/mobile/route', coordsParam],
    queryFn: async () => {
      if (!coordsParam) throw new Error('No coords');
      return apiRequest('GET', `/api/mobile/route?coords=${encodeURIComponent(coordsParam)}`);
    },
    enabled: !!coordsParam,
    staleTime: 300000,
  });

  const trafficLegMap = useMemo(() => {
    const map = new Map<number | string, { duration: number; durationWithoutTraffic?: number }>();
    if (!routeData?.trips?.[0]?.legs || activeOrders.length === 0) return map;
    const hasDriverStart = !!routeOrigin;
    const legs = routeData.trips[0].legs;
    activeOrders.forEach((order, idx) => {
      const legIdx = hasDriverStart ? idx : (idx > 0 ? idx - 1 : -1);
      if (legIdx >= 0 && legIdx < (legs?.length || 0)) {
        const leg = legs![legIdx];
        map.set(order.id, { duration: leg.duration, durationWithoutTraffic: leg.durationWithoutTraffic });
      }
    });
    return map;
  }, [routeData, activeOrders, routeOrigin]);

  const statusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: number | string; status: OrderStatus }) =>
      apiRequest('PATCH', `/api/mobile/orders/${orderId}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/summary'] });
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/my-orders', selectedDate] });
    },
    onError: () => {
      triggerNotification(NotificationFeedbackType.Error);
    },
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const FINISHED_STATUSES = ['utford', 'completed', 'avslutad', 'fakturerad', 'impossible', 'failed'];

  const conflictMap = useMemo(() => {
    const map = new Map<string | number, ConflictInfo>();
    const candidates = (orders || []).filter(o => !CONFLICT_FINISHED_STATUSES.includes(o.status));
    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i];
        const b = candidates[j];
        const wa = getOrderTimeWindowMs(a);
        const wb = getOrderTimeWindowMs(b);
        if (!wa || !wb) continue;
        const [aStart, aEnd] = wa;
        const [bStart, bEnd] = wb;
        if (aStart < bEnd && bStart < aEnd) {
          if (!map.has(a.id)) {
            map.set(a.id, {
              orderNumber: b.orderNumber,
              timeRange: `${formatTimeMs(bStart)}–${formatTimeMs(bEnd)}`,
              severity: CONFLICT_ACTIVE_STATUSES.includes(a.status) ? 'danger' : 'warning',
            });
          }
          if (!map.has(b.id)) {
            map.set(b.id, {
              orderNumber: a.orderNumber,
              timeRange: `${formatTimeMs(aStart)}–${formatTimeMs(aEnd)}`,
              severity: CONFLICT_ACTIVE_STATUSES.includes(b.status) ? 'danger' : 'warning',
            });
          }
        }
      }
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const sorted = [...((orders || []).filter(o => o.status !== 'cancelled'))].sort((a, b) => {
      const aFinished = FINISHED_STATUSES.includes(a.status);
      const bFinished = FINISHED_STATUSES.includes(b.status);
      if (aFinished && bFinished && a.completedAt && b.completedAt) {
        return new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime();
      }
      if (escalatedOrderId != null) {
        const aEsc = String(a.id) === String(escalatedOrderId) ? 1 : 0;
        const bEsc = String(b.id) === String(escalatedOrderId) ? 1 : 0;
        if (aEsc !== bEsc) return bEsc - aEsc;
      }
      return 0;
    });
    return sorted;
  }, [orders, escalatedOrderId]);

  // Tablet-only list: apply the toolbar's search/status-filter/sort on top of the
  // base filtered list. Phone keeps `filteredOrders` untouched.
  const tabletOrders = useMemo(() => {
    let list = [...filteredOrders];
    const q = searchText.trim().toLowerCase();
    if (q) {
      list = list.filter(o =>
        (o.orderNumber || '').toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.address || '').toLowerCase().includes(q) ||
        (o.city || '').toLowerCase().includes(q)
      );
    }
    if (statusFilter === 'aktiva') {
      list = list.filter(o => !FINISHED_STATUSES.includes(o.status));
    } else if (statusFilter === 'klara') {
      list = list.filter(o => FINISHED_STATUSES.includes(o.status));
    }
    if (sortBy === 'tid') {
      list.sort((a, b) =>
        (a.scheduledTimeStart || a.scheduledStartTime || '~').localeCompare(
          b.scheduledTimeStart || b.scheduledStartTime || '~',
        ),
      );
    } else if (sortBy === 'avstand') {
      const dist = (o: Order) =>
        estimateTravelMinutes(
          currentPosition?.latitude, currentPosition?.longitude,
          o.latitude, o.longitude,
        ) ?? Number.POSITIVE_INFINITY;
      list.sort((a, b) => dist(a) - dist(b));
    } else if (sortBy === 'prioritet') {
      const rank = (o: Order) => (o.priority === 'urgent' ? 0 : 1);
      list.sort((a, b) => rank(a) - rank(b));
    }
    return list;
  }, [filteredOrders, searchText, statusFilter, sortBy, currentPosition]);

  const displayOrders = isTabletLandscape ? tabletOrders : filteredOrders;

  const handleAdvance = useCallback((orderId: number | string, nextStatus: OrderStatus) => {
    statusMutation.mutate({ orderId, status: nextStatus });
  }, [statusMutation]);

  const handleDeviation = useCallback((orderId: number | string) => {
    navigation.navigate('ReportDeviation', { orderId });
  }, [navigation]);

  const firstSwipeableId = displayOrders.find(o => canSwipe(o))?.id;
  // Derive "current" from the raw day dataset (not the display-sorted/escalated
  // list) so Home and Orders always agree on which job is "på tur".
  const currentOrderId = getCurrentOrderId(orders || []);
  const dayProgress = getDayProgress(orders);

  const toggleSelect = useCallback((orderId: number | string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      const key = String(orderId);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleSelectMode = useCallback(() => {
    setSelectMode(prev => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  }, []);

  // Bulk advance: step each selected order to its next status sequentially. Each
  // mutation invalidates the order queries on success (see statusMutation).
  const handleBulkAdvance = useCallback(async () => {
    const keys = Array.from(selectedIds);
    for (const key of keys) {
      const order = (orders || []).find(o => String(o.id) === key);
      if (!order) continue;
      const next = getNextStatus(order.status);
      if (!next) continue;
      try {
        await statusMutation.mutateAsync({ orderId: order.id, status: next });
      } catch {
        // Per-order failure already surfaced via the mutation's onError; keep going.
      }
    }
    setSelectedIds(new Set());
    setSelectMode(false);
  }, [selectedIds, orders, statusMutation]);

  // Tablet master-detail: in select mode a tap toggles selection; otherwise it
  // updates the right pane. Phone keeps navigating to the OrderDetail screen.
  const handleOpenOrder = useCallback((orderId: number | string) => {
    if (isTabletLandscape && selectMode) {
      toggleSelect(orderId);
      return;
    }
    if (isTabletLandscape) {
      setSelectedOrderId(orderId);
    } else {
      navigation.navigate('OrderDetail', { orderId });
    }
  }, [isTabletLandscape, selectMode, toggleSelect, navigation]);

  // Keep a valid selection in the detail pane: when the selection is missing or
  // no longer in the visible list, fall back to the current job, else the first.
  useEffect(() => {
    if (!isTabletLandscape || displayOrders.length === 0) return;
    const stillVisible = selectedOrderId != null
      && displayOrders.some(o => String(o.id) === String(selectedOrderId));
    if (stillVisible) return;
    const fallback = currentOrderId != null
      && displayOrders.some(o => String(o.id) === String(currentOrderId))
      ? currentOrderId
      : displayOrders[0].id;
    setSelectedOrderId(fallback);
  }, [isTabletLandscape, displayOrders, selectedOrderId, currentOrderId]);

  // Tablet keyboard navigation (web/hardware-keyboard best-effort; native no-op).
  // Arrows / j-k step the detail-pane selection through the visible list.
  const moveSelection = useCallback((delta: number) => {
    if (displayOrders.length === 0) return;
    const idx = displayOrders.findIndex(o => String(o.id) === String(selectedOrderId));
    const nextIdx = idx < 0
      ? 0
      : Math.min(displayOrders.length - 1, Math.max(0, idx + delta));
    setSelectedOrderId(displayOrders[nextIdx].id);
  }, [displayOrders, selectedOrderId]);

  const keyboardHandlers = useMemo(() => ({
    onMoveUp: () => moveSelection(-1),
    onMoveDown: () => moveSelection(1),
    onOpen: () => {
      if (selectedOrderId != null) handleOpenOrder(selectedOrderId);
    },
    onClear: () => {
      if (selectMode) {
        setSelectMode(false);
        setSelectedIds(new Set());
      } else if (searchText.length > 0) {
        setSearchText('');
      }
    },
    onFocusSearch: () => searchInputRef.current?.focus(),
  }), [moveSelection, selectMode, searchText, selectedOrderId, handleOpenOrder]);

  useKeyboardShortcuts(keyboardHandlers, isTabletLandscape);

  // Leaving tablet landscape (rotate to portrait / phone) clears any tablet-only
  // selection so stale highlights/select-mode never surface on the phone path.
  useEffect(() => {
    if (!isTabletLandscape) {
      setSelectMode(false);
      setSelectedIds(new Set());
    }
  }, [isTabletLandscape]);

  const renderOrder = useCallback(({ item: order, index }: { item: Order; index: number }) => {
    const trafficLeg = trafficLegMap.get(order.id);
    let travelTime: string | null = null;
    if (trafficLeg) {
      const trafficMin = Math.round(trafficLeg.duration / 60);
      travelTime = formatTravelTime(trafficMin);
    } else {
      const travelMin = estimateTravelMinutes(
        currentPosition?.latitude, currentPosition?.longitude,
        order.latitude, order.longitude
      );
      travelTime = formatTravelTime(travelMin);
    }
    const isEscalated = escalatedOrderId != null && String(order.id) === String(escalatedOrderId);
    const checked = selectMode && selectedIds.has(String(order.id));
    const detailSelected = !selectMode && isTabletLandscape
      && selectedOrderId != null && String(order.id) === String(selectedOrderId);
    return (
      <SwipeableOrderCard
        order={order}
        onPress={() => handleOpenOrder(order.id)}
        onAdvance={handleAdvance}
        onDeviation={handleDeviation}
        travelTime={travelTime}
        isFirstSwipeable={order.id === firstSwipeableId}
        isEscalatedUrgent={isEscalated}
        conflictInfo={conflictMap.get(order.id)}
        seq={index + 1}
        isCurrent={currentOrderId != null && order.id === currentOrderId}
        isSelected={checked || detailSelected}
        selectMode={isTabletLandscape && selectMode}
        isChecked={checked}
        navigation={navigation}
      />
    );
  }, [currentPosition, navigation, handleAdvance, handleDeviation, handleOpenOrder, firstSwipeableId, trafficLegMap, escalatedOrderId, conflictMap, currentOrderId, isTabletLandscape, selectedOrderId, selectMode, selectedIds]);

  const listColumn = (
    <>
      <View style={[styles.dateNav, { marginTop: headerHeight + Spacing.sm }]}>
        <Pressable
          style={({ pressed }) => [styles.dateNavBtn, pressed ? { opacity: 0.5 } : null]}
          onPress={() => setSelectedDate(shiftDate(selectedDate, -1))}
          testID="button-date-prev"
          hitSlop={12}
        >
          <Text style={styles.dateNavArrow}>{'‹'}</Text>
        </Pressable>
        <Pressable
          style={styles.dateNavCenter}
          onPress={() => setSelectedDate(new Date().toISOString().split('T')[0])}
          testID="button-date-today"
        >
          <Feather name="calendar" size={16} color={isToday ? Colors.primary : Colors.textSecondary} />
          <ThemedText variant="subheading" color={isToday ? Colors.primary : Colors.text} style={{ fontWeight: '700' }}>
            {formatDateLabel(selectedDate)}
          </ThemedText>
          {!isToday ? (
            <View style={styles.todayBadge}>
              <ThemedText variant="caption" color={Colors.textInverse} style={{ fontWeight: '700', fontSize: 11 }}>
                Idag
              </ThemedText>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.dateNavBtn, pressed && !isAtMax ? { opacity: 0.5 } : null]}
          onPress={() => {
            if (!isAtMax) setSelectedDate(shiftDate(selectedDate, 1));
          }}
          disabled={isAtMax}
          testID="button-date-next"
          hitSlop={12}
        >
          <Text style={[styles.dateNavArrow, isAtMax ? styles.dateNavArrowDisabled : null]}>{'›'}</Text>
        </Pressable>
      </View>

      {isTabletLandscape ? (
        <View style={styles.toolbar}>
          <View style={styles.searchBox}>
            <Feather name="search" size={16} color={Colors.textMuted} />
            <TextInput
              ref={searchInputRef}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Sök uppdrag, kund, adress..."
              placeholderTextColor={Colors.textMuted}
              style={styles.searchInput}
              testID="input-orders-search"
              returnKeyType="search"
            />
            {searchText.length > 0 ? (
              <Pressable onPress={() => setSearchText('')} hitSlop={8} testID="button-search-clear">
                <Feather name="x" size={16} color={Colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.chipGroupRow}>
            <View style={styles.chipGroup}>
              {([['alla', 'Alla'], ['aktiva', 'Aktiva'], ['klara', 'Klara']] as const).map(([key, label]) => (
                <HoverPressable
                  key={key}
                  onPress={() => setStatusFilter(key)}
                  style={[styles.chip, statusFilter === key ? styles.chipActive : null]}
                  hoverStyle={statusFilter === key ? null : styles.chipHover}
                  testID={`chip-status-${key}`}
                >
                  <ThemedText variant="caption" color={statusFilter === key ? Colors.textInverse : Colors.textSecondary} style={styles.chipText}>
                    {label}
                  </ThemedText>
                </HoverPressable>
              ))}
            </View>
            <View style={styles.chipGroup}>
              {([['tid', 'Tid'], ['avstand', 'Avstånd'], ['prioritet', 'Prioritet']] as const).map(([key, label]) => (
                <HoverPressable
                  key={key}
                  onPress={() => setSortBy(key)}
                  style={[styles.chip, sortBy === key ? styles.chipActive : null]}
                  hoverStyle={sortBy === key ? null : styles.chipHover}
                  testID={`chip-sort-${key}`}
                >
                  <ThemedText variant="caption" color={sortBy === key ? Colors.textInverse : Colors.textSecondary} style={styles.chipText}>
                    {label}
                  </ThemedText>
                </HoverPressable>
              ))}
            </View>
            <HoverPressable
              onPress={toggleSelectMode}
              style={[styles.chip, styles.chipStandalone, selectMode ? styles.chipActive : null]}
              hoverStyle={selectMode ? null : styles.chipHover}
              testID="button-select-mode"
            >
              <Feather name={selectMode ? 'x' : 'check-square'} size={14} color={selectMode ? Colors.textInverse : Colors.textSecondary} />
              <ThemedText variant="caption" color={selectMode ? Colors.textInverse : Colors.textSecondary} style={styles.chipText}>
                {selectMode ? 'Avbryt' : 'Välj'}
              </ThemedText>
            </HoverPressable>
          </View>

          {selectMode ? (
            <View style={styles.bulkBar}>
              <ThemedText variant="label" color={Colors.text}>
                {selectedIds.size} valda
              </ThemedText>
              <View style={styles.bulkActions}>
                <HoverPressable
                  onPress={() => setSelectedIds(new Set())}
                  style={[styles.bulkBtn, styles.bulkBtnGhost]}
                  hoverStyle={styles.chipHover}
                  disabled={selectedIds.size === 0}
                  testID="button-bulk-clear"
                >
                  <ThemedText variant="caption" color={Colors.textSecondary} style={styles.chipText}>Rensa</ThemedText>
                </HoverPressable>
                <HoverPressable
                  onPress={handleBulkAdvance}
                  style={[styles.bulkBtn, styles.bulkBtnPrimary, selectedIds.size === 0 ? styles.bulkBtnDisabled : null]}
                  hoverStyle={styles.bulkBtnPrimaryHover}
                  disabled={selectedIds.size === 0 || statusMutation.isPending}
                  testID="button-bulk-advance"
                >
                  <Feather name="play" size={14} color={Colors.textInverse} />
                  <ThemedText variant="caption" color={Colors.textInverse} style={styles.chipText}>Framsteg</ThemedText>
                </HoverPressable>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {isLoading ? (
        <ActivityIndicator color={Colors.primary} style={styles.loader} />
      ) : (
        <FlashList
          data={displayOrders}
          renderItem={renderOrder}
          ItemSeparatorComponent={TimelineSeparator}
          ListHeaderComponent={
            dayProgress.total > 0 ? (
              <View style={styles.dayProgressHeader} testID="orders-day-progress">
                <View style={styles.dayProgressTextRow}>
                  <Feather name="check-circle" size={14} color={Colors.success} />
                  <ThemedText variant="label" color={Colors.text}>{dayProgress.text}</ThemedText>
                  {dayProgress.remaining > 0 ? (
                    <ThemedText variant="caption" color={Colors.textSecondary}>
                      · {dayProgress.remaining} kvar
                    </ThemedText>
                  ) : null}
                </View>
                <View style={styles.dayProgressTrack}>
                  <View style={[styles.dayProgressFill, { width: `${Math.round(dayProgress.ratio * 100)}%` }]} />
                </View>
              </View>
            ) : null
          }
          contentContainerStyle={{
            paddingHorizontal: Spacing.lg,
            paddingBottom: tabBarHeight + Spacing.xl,
          }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name={isToday ? 'inbox' : 'calendar'} size={48} color={Colors.textMuted} />
              <ThemedText variant="body" color={Colors.textMuted}>
                {isToday ? 'Inga uppdrag idag' : `Inga uppdrag ${formatDateLabel(selectedDate)}`}
              </ThemedText>
              {!isToday ? (
                <Pressable
                  onPress={() => setSelectedDate(new Date().toISOString().split('T')[0])}
                  style={styles.backToTodayBtn}
                  testID="button-back-to-today"
                >
                  <Feather name="arrow-left" size={14} color={Colors.primary} />
                  <ThemedText variant="label" color={Colors.primary}>Tillbaka till idag</ThemedText>
                </Pressable>
              ) : null}
            </View>
          }
        />
      )}
    </>
  );

  if (isTabletLandscape) {
    return (
      <View style={[styles.container, styles.splitRow]}>
        <View style={styles.splitListPane}>{listColumn}</View>
        <View style={styles.splitDetailPane}>
          <OrderDetailScreen embedded embeddedOrderId={selectedOrderId} navigation={navigation} onNavigateToOrder={setSelectedOrderId} />
        </View>
      </View>
    );
  }

  return <View style={styles.container}>{listColumn}</View>;
}

// Themed style factory: re-evaluated by useThemedStyles whenever the
// tenant's brand colors change so primary brand fields update in place
// without remounting the screen.
const createOrdersStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  // Tablet landscape master-detail. Phone/portrait paths never reference these.
  splitRow: {
    flexDirection: 'row',
  },
  splitListPane: {
    width: '38%',
    minWidth: 320,
    maxWidth: 460,
  },
  splitDetailPane: {
    flex: 1,
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
    backgroundColor: Colors.background,
  },
  selectedCard: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  // Pointer hover affordance (web/trackpad only; onHoverIn never fires on touch).
  cardHover: {
    borderWidth: 1,
    borderColor: Colors.primary + '66',
  },
  selectCheckbox: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    zIndex: 5,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.round,
  },
  // Tablet-only toolbar (search / filter / sort / select). Never rendered on phone.
  toolbar: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    height: 42,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    paddingVertical: 0,
  },
  chipGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chipGroup: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: 3,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  chipActive: {
    backgroundColor: Colors.primary,
  },
  chipHover: {
    backgroundColor: Colors.primary + '14',
  },
  chipStandalone: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipText: {
    fontWeight: '600',
  },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primaryLight + '22',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  bulkActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  bulkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
  },
  bulkBtnGhost: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bulkBtnPrimary: {
    backgroundColor: Colors.primary,
  },
  bulkBtnPrimaryHover: {
    opacity: 0.85,
  },
  bulkBtnDisabled: {
    opacity: 0.4,
  },
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    marginHorizontal: Spacing.lg,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  dateNavBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNavArrow: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '300',
    color: '#1B4B6B',
  },
  dateNavArrowDisabled: {
    color: '#B0BEC5',
  },
  dateNavCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  todayBadge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.round,
    marginLeft: Spacing.xs,
  },
  orderPressable: {
    position: 'relative',
  },
  orderCard: {
    padding: 0,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  lockedCard: {
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: Colors.dangerLight,
  },
  finishedCard: {
    backgroundColor: '#F0F9F4',
    opacity: 0.85,
  },
  finishedCheckOverlay: {
    position: 'absolute',
    right: 14,
    top: 10,
    zIndex: 2,
  },
  finishedCheckCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.statusCompleted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishedInner: {
    opacity: 0.7,
  },
  statusStripe: {
    width: 4,
    borderTopLeftRadius: BorderRadius.lg,
    borderBottomLeftRadius: BorderRadius.lg,
  },
  orderInner: {
    flex: 1,
    padding: Spacing.md,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  timeColumn: {
    alignItems: 'center',
    minWidth: 50,
  },
  lockIcon: {
    marginTop: 4,
  },
  orderContent: {
    flex: 1,
    gap: 2,
  },
  orderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderNumberWithCodes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  dayProgressHeader: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  dayProgressTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  dayProgressTrack: {
    height: 6,
    backgroundColor: Colors.borderLight,
    borderRadius: 3,
    overflow: 'hidden',
  },
  dayProgressFill: {
    height: '100%',
    backgroundColor: Colors.success,
    borderRadius: 3,
  },
  currentCard: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  seqBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seqBadgeCurrent: {
    backgroundColor: Colors.primary,
  },
  seqBadgeFinished: {
    backgroundColor: Colors.successLight,
  },
  seqBadgeText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.textSecondary,
  },
  seqBadgeTextCurrent: {
    color: Colors.textInverse,
  },
  onTurTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  onTurTagText: {
    fontSize: 9,
    fontFamily: 'Inter_600SemiBold',
  },
  execCodesRow: {
    flexDirection: 'row',
    gap: 3,
  },
  execCodeBadge: {
    backgroundColor: Colors.infoLight,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  execCodeText: {
    fontSize: 8,
    fontFamily: 'Inter_600SemiBold',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  travelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.infoLight,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: BorderRadius.sm,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 1,
  },
  durationText: {
    fontSize: 9,
  },
  travelText: {
    fontSize: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  urgentTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  escalatedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dependencyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.infoLight,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: BorderRadius.sm,
  },
  preTaskTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.secondaryLight,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: BorderRadius.sm,
  },
  restrictionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFF3E0',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: BorderRadius.sm,
  },
  swipeHintAnimated: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 'auto',
  },
  swipeHintLabel: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
  },
  swipeHintSmall: {
    marginLeft: 'auto',
    opacity: 0.4,
  },
  tagText: {
    fontSize: 9,
  },
  timelineSeparator: {
    height: 12,
    paddingLeft: 5 + Spacing.md + 25,
    justifyContent: 'center',
  },
  timelineLine: {
    width: 2,
    height: '100%',
    backgroundColor: Colors.primaryLight,
    borderRadius: 1,
    opacity: 0.5,
  },
  progressSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 4,
  },
  progressBarBg: {
    flex: 1,
    height: 6,
    backgroundColor: Colors.borderLight,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.secondary,
    borderRadius: 3,
  },
  progressText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    minWidth: 24,
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.xxxl * 2,
  },
  backToTodayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.primary + '15',
    marginTop: Spacing.sm,
  },
  swipeActionsContainer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  swipeActionRight: {
    width: ACTION_WIDTH,
    height: '100%',
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopLeftRadius: BorderRadius.lg,
    borderBottomLeftRadius: BorderRadius.lg,
    gap: 2,
  },
  swipeActionLeft: {
    width: ACTION_WIDTH,
    height: '100%',
    backgroundColor: Colors.warning,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopRightRadius: BorderRadius.lg,
    borderBottomRightRadius: BorderRadius.lg,
    gap: 2,
    marginLeft: 'auto',
  },
  swipeActionText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
  },
});
