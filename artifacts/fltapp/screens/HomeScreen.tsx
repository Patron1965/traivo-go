import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
import { View, ScrollView, RefreshControl, Animated, Pressable } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import Svg, { Path, Circle } from 'react-native-svg';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { triggerNotification, NotificationFeedbackType } from '../lib/haptics';
import { triggerHaptic } from '../utils/haptics';
import { useAuth } from '../context/AuthContext';
import { ThemedText } from '../components/ThemedText';
import { Colors, Spacing } from '../constants/theme';
import { apiRequest } from '../lib/query-client';
import { fetchDrivingDistance } from '../lib/travel-time';
import { useGpsTracking, subscribeGeofenceArrival } from '../hooks/useGpsTracking';
import { useTeam } from '../hooks/useTeam';
import { useOfflinePendingCount } from '../hooks/useOfflineSync';
import { useDisruptionMonitor } from '../hooks/useDisruptionMonitor';
import { useWebSocket } from '../hooks/useWebSocket';
import { WorkTimeCard } from '../components/home/WorkTimeCard';
import { NextStepCard } from '../components/home/NextStepCard';
import { OrderPreviewList } from '../components/home/OrderPreviewList';
import { JobActionBar } from '../components/JobActionBar';
import { CarryOverBanner } from '../components/home/CarryOverBanner';
import { SyncStatusRow } from '../components/home/SyncStatusRow';
import { TeamPartnerBanner } from '../components/home/TeamPartnerBanner';
import { BreakSuggestionCard } from '../components/home/BreakSuggestionCard';
import { TenMinWarningCard } from '../components/home/TenMinWarningCard';
import { ContextNudgeCard } from '../components/home/ContextNudgeCard';
import { VoiceCommandOverlay } from '../components/home/VoiceCommandOverlay';
import { CameraContextModal, type PhotoContext } from '../components/CameraContextModal';
import { useVoiceCommands } from '../hooks/useVoiceCommands';
import { createHomeStyles } from './HomeScreen.styles';
import { useThemedStyles } from '../context/BrandingContext';
import { computeNextStep, getCurrentOrderId } from '../lib/nextStep';
import { getUncompletedTodoCount } from './TodoScreen';
import { formatWorkTime, computeBreakSuggestion } from './HomeScreen.utils';
import type { TimeSummary } from './HomeScreen.utils';
import {
  computeShiftStartNudge,
  computeLastTaskNudge,
  computeWeatherPhotoNudge,
  computeNearNextOrderNudge,
} from './HomeScreen.nudges';
import type { ContextNudge } from './HomeScreen.nudges';
import type { Order, DaySummary, WeatherData } from '../types';

interface HomeNavigation {
  navigate: (screen: string, params?: Record<string, unknown>) => void;
  setOptions: (opts: Record<string, unknown>) => void;
}

const NUDGE_META: Record<
  ContextNudge['type'],
  { icon: React.ComponentProps<typeof Feather>['name']; color: string; opensCamera?: boolean }
> = {
  nearNextOrder: { icon: 'navigation', color: Colors.primary },
  lastTask: { icon: 'flag', color: Colors.success },
  weatherPhoto: { icon: 'camera', color: Colors.warning, opensCamera: true },
  shiftStart: { icon: 'sunrise', color: Colors.info },
};

export function HomeScreen({ navigation }: { navigation: HomeNavigation }) {
  const styles = useThemedStyles(createHomeStyles);
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { user, isOnline } = useAuth();

  const { data: orders, isLoading: ordersLoading, refetch: refetchOrders } = useQuery<Order[]>({
    queryKey: ['/api/mobile/my-orders'],
  });

  const { data: summary, refetch: refetchSummary } = useQuery<DaySummary>({
    queryKey: ['/api/mobile/summary'],
  });

  const { data: weather } = useQuery<WeatherData>({
    queryKey: ['/api/mobile/weather'],
    staleTime: 600000,
  });

  const { data: timeSummary } = useQuery<TimeSummary>({
    queryKey: ['/api/mobile/time-summary'],
    refetchInterval: 60000,
  });

  const { currentPosition, setNextOrderGeofence } = useGpsTracking();
  const { partner } = useTeam();
  const pendingCount = useOfflinePendingCount();
  useDisruptionMonitor();

  const { data: integrationsHealth } = useQuery<{ status: string; integrations: Array<{ name: string; status: string; critical?: boolean }> }>({
    queryKey: ['/api/v1/system/integrations/health'],
    staleTime: 55000,
    refetchInterval: 60000,
  });
  const isDegraded = integrationsHealth?.status === 'degraded' ||
    integrationsHealth?.integrations?.some(i => i.critical && i.status !== 'ok' && i.status !== 'healthy');

  const [geofenceArrival, setGeofenceArrival] = useState<{ orderId: string; address: string } | null>(null);
  const [todoCount, setTodoCount] = useState(0);

  useEffect(() => {
    return subscribeGeofenceArrival((orderId, address) => {
      setGeofenceArrival({ orderId, address });
    });
  }, []);

  useEffect(() => {
    const load = () => { getUncompletedTodoCount().then(setTodoCount).catch(() => {}); };
    load();
    const unsub = (navigation as { addListener?: (e: string, cb: () => void) => (() => void) }).addListener?.('focus', load);
    return unsub;
  }, [navigation]);

  const [slaBannerOrder, setSlaBannerOrder] = useState<{ orderId: string; orderNumber?: string } | null>(null);
  const { addHandler } = useWebSocket(user?.resourceId, user?.teamId);
  useEffect(() => {
    return addHandler((event) => {
      if (event.type === 'sla_risk_critical') {
        const data = event.data;
        if (data?.orderId) setSlaBannerOrder({ orderId: String(data.orderId), orderNumber: data.orderNumber });
      }
    });
  }, [addHandler]);

  const syncBadgeOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(syncBadgeOpacity, {
      toValue: pendingCount > 0 ? 1 : 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [pendingCount, syncBadgeOpacity]);

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchOrders(), refetchSummary()]);
    setRefreshing(false);
  }, [refetchOrders, refetchSummary]);

  const activeOrders = orders?.filter(o => o.status !== 'completed' && o.status !== 'utford' && o.status !== 'avslutad' && o.status !== 'cancelled') || [];
  const nextStep = useMemo(() => computeNextStep(orders), [orders]);
  const nextOrder = nextStep.order;
  const currentOrderId = useMemo(() => getCurrentOrderId(activeOrders), [activeOrders]);

  const queryClient = useQueryClient();
  const [cameraModalVisible, setCameraModalVisible] = useState(false);
  const voice = useVoiceCommands({ navigation, activeOrders, isOnline, queryClient });

  function handleContextSelect(ctx: PhotoContext) {
    setCameraModalVisible(false);
    if (!nextOrder) return;
    if (ctx.type === 'documentation') {
      navigation.navigate('CameraCapture', { orderId: nextOrder.id, contextType: 'documentation', contextLabel: 'Dokumentation' });
    } else if (ctx.type === 'inspection') {
      navigation.navigate('Inspection', { orderId: nextOrder.id, focusCategory: ctx.categoryKey, focusSlot: ctx.photoSlot, focusLabel: ctx.categoryLabel });
    } else if (ctx.type === 'deviation') {
      navigation.navigate('ReportDeviation', { orderId: nextOrder.id, prefilledCategory: ctx.categoryKey });
    }
  }

  useEffect(() => {
    const GEOFENCE_STATUSES = new Set(['dispatched', 'en_route']);
    if (
      nextOrder &&
      nextOrder.latitude != null &&
      nextOrder.longitude != null &&
      GEOFENCE_STATUSES.has(nextOrder.status)
    ) {
      setNextOrderGeofence({
        orderId: String(nextOrder.id),
        lat: nextOrder.latitude,
        lng: nextOrder.longitude,
        address: nextOrder.address || nextOrder.customerName || '',
      });
    } else {
      setNextOrderGeofence(null);
    }
  }, [nextOrder?.id, nextOrder?.status, nextOrder?.latitude, nextOrder?.longitude, setNextOrderGeofence]);

  const { data: nextOrderDistance } = useQuery({
    queryKey: ['/api/mobile/distance', currentPosition?.latitude, currentPosition?.longitude, nextOrder?.latitude, nextOrder?.longitude],
    queryFn: async () => {
      if (!currentPosition?.latitude || !currentPosition?.longitude || !nextOrder?.latitude || !nextOrder?.longitude) return null;
      return fetchDrivingDistance(currentPosition.latitude, currentPosition.longitude, nextOrder.latitude, nextOrder.longitude);
    },
    enabled: !!currentPosition?.latitude && !!nextOrder?.latitude,
    staleTime: 15 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  const completedCount = orders?.filter(o => o.status === 'completed' || o.status === 'utford' || o.status === 'avslutad').length || 0;
  const totalCount = orders?.length || 0;
  const progress = totalCount > 0 ? completedCount / totalCount : 0;
  const lockedCount = orders?.filter(o => o.isLocked).length || 0;

  const today = new Date();
  const dateStr = today.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });

  const breakSuggestion = useMemo(() => computeBreakSuggestion(orders), [orders]);
  const [breakDismissed, setBreakDismissed] = React.useState(false);

  const [carryOverDismissed, setCarryOverDismissed] = useState(false);
  const carryOverOrders = useMemo(() => {
    if (!orders) return [];
    const todayStr = new Date().toISOString().split('T')[0];
    return orders.filter(o => {
      if (!o.scheduledDate) return false;
      const scheduled = typeof o.scheduledDate === 'string' ? o.scheduledDate.split('T')[0] : '';
      return scheduled < todayStr && !['completed', 'utford', 'avslutad', 'fakturerad', 'cancelled', 'impossible'].includes(o.status);
    });
  }, [orders]);

  const [carryOverError, setCarryOverError] = useState<string | null>(null);
  const carryOverMutation = useMutation({
    mutationFn: () => apiRequest('POST', '/api/mobile/work-orders/carry-over', {}),
    onSuccess: () => {
      triggerNotification(NotificationFeedbackType.Success);
      setCarryOverError(null);
      refetchOrders();
    },
    onError: () => {
      triggerNotification(NotificationFeedbackType.Error);
      setCarryOverError('Kunde inte flytta ordrar. Försök igen.');
    },
  });

  const taskSummary = useMemo(() => {
    if (!orders || orders.length === 0) return null;
    const typeCounts: Record<string, number> = {};
    for (const o of orders) {
      const t = o.objectType || 'Uppdrag';
      typeCounts[t] = (typeCounts[t] || 0) + 1;
    }
    return Object.entries(typeCounts).map(([type, count]) => `${count} ${type.toLowerCase()}`).join(', ');
  }, [orders]);

  const [tenMinWarningDismissed, setTenMinWarningDismissed] = React.useState(false);
  const tenMinWarning = useMemo(() => {
    if (!orders || orders.length === 0) return null;
    const now = Date.now();
    for (const o of orders) {
      if (o.status === 'completed' || o.status === 'utford' || o.status === 'avslutad' || o.status === 'cancelled') continue;
      const timeStr = o.scheduledTimeStart || o.scheduledStartTime;
      if (!timeStr) continue;
      const ds = o.scheduledDate ? o.scheduledDate.split('T')[0] : new Date().toISOString().split('T')[0];
      const scheduled = new Date(`${ds}T${timeStr}:00`).getTime();
      if (isNaN(scheduled)) continue;
      const diff = scheduled - now;
      if (diff > 0 && diff <= 10 * 60 * 1000) {
        return { order: o, minutesLeft: Math.ceil(diff / 60000) };
      }
    }
    return null;
  }, [orders]);

  const [dismissedNudges, setDismissedNudges] = useState<Record<string, boolean>>({});
  const dismissNudge = useCallback((key: string) => {
    triggerHaptic('light');
    setDismissedNudges(prev => ({ ...prev, [key]: true }));
  }, []);

  const contextNudges = useMemo(() => {
    const list: ContextNudge[] = [];
    // Nästan framme har högst prioritet (tidskänsligt), sedan sista uppdraget,
    // väderknuff och slutligen skiftöversikt.
    const near = computeNearNextOrderNudge(nextOrder, nextOrderDistance?.distanceKm, !!geofenceArrival);
    if (near) list.push(near);
    const last = computeLastTaskNudge(orders);
    if (last) list.push(last);
    const photo = computeWeatherPhotoNudge(weather, activeOrders.length > 0);
    if (photo) list.push(photo);
    // Skiftöversikt döljs när en 10-minutersvarning redan upptar JUST NU-zonen.
    if (!(tenMinWarning && !tenMinWarningDismissed)) {
      const shift = computeShiftStartNudge(orders);
      if (shift) list.push(shift);
    }
    // Begränsa till de två högst prioriterade så att NOTISER-zonen inte blir
    // överbelamrad (t.ex. när både "nästan framme" och "1 uppdrag kvar" matchar).
    return list.filter(n => !dismissedNudges[n.key]).slice(0, 2);
  }, [
    nextOrder,
    nextOrderDistance?.distanceKm,
    geofenceArrival,
    orders,
    weather,
    activeOrders.length,
    tenMinWarning,
    tenMinWarningDismissed,
    dismissedNudges,
  ]);

  // Determine which zones have content to render
  const hasJustNow = totalCount > 0 || !!nextOrder || !!timeSummary || (tenMinWarning && !tenMinWarningDismissed);
  const hasIdag = totalCount > 0 || !!taskSummary || activeOrders.length > 0;
  const hasNotices =
    contextNudges.length > 0 ||
    todoCount > 0 ||
    pendingCount > 0 ||
    (carryOverOrders.length > 0 && !carryOverDismissed) ||
    (breakSuggestion && !breakDismissed) ||
    !!partner ||
    (weather?.warnings && weather.warnings.length > 0);

  return (
    <View style={styles.outerContainer}>
      {isDegraded ? (
        <View style={styles.degradedBanner} testID="banner-degraded">
          <Feather name="alert-circle" size={14} color="#fff" />
          <ThemedText variant="caption" color="#fff" style={{ flex: 1 }}>
            Anslutningen till Traivo One är begränsad — viss data kan vara försenad.
          </ThemedText>
        </View>
      ) : null}
      {geofenceArrival ? (
        <View style={styles.geofenceBanner} testID="banner-geofence">
          <Feather name="map-pin" size={16} color="#fff" />
          <ThemedText variant="caption" color="#fff" style={styles.geofenceBannerText}>
            Du är framme vid {geofenceArrival.address || 'destinationen'}! Vill du markera som "På plats"?
          </ThemedText>
          <Pressable
            onPress={() => {
              if (nextOrder) navigation.navigate('OrderDetail', { orderId: geofenceArrival.orderId });
              setGeofenceArrival(null);
            }}
            testID="button-geofence-go"
          >
            <Feather name="arrow-right" size={18} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setGeofenceArrival(null)} testID="button-geofence-dismiss">
            <Feather name="x" size={16} color="rgba(255,255,255,0.7)" />
          </Pressable>
        </View>
      ) : null}
      {slaBannerOrder ? (
        <View style={styles.slaBanner} testID="banner-sla-risk">
          <Feather name="clock" size={14} color="#fff" />
          <ThemedText variant="caption" color="#fff" style={{ flex: 1 }}>
            SLA-risk: order {slaBannerOrder.orderNumber || slaBannerOrder.orderId} riskerar att inte slutföras i tid.
          </ThemedText>
          <Pressable onPress={() => setSlaBannerOrder(null)} testID="button-dismiss-sla-banner">
            <Feather name="x" size={16} color="#fff" />
          </Pressable>
        </View>
      ) : null}
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.lg, paddingBottom: tabBarHeight + Spacing.xl },
        ]}
        scrollIndicatorInsets={{ bottom: tabBarHeight }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        <View style={styles.greeting}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ThemedText variant="caption" style={styles.dateText}>{dateStr}</ThemedText>
              {weather?.warnings && weather.warnings.length > 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FEF3CD', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 }}>
                  <Feather name="alert-triangle" size={12} color={Colors.warning} />
                  <ThemedText variant="caption" color={Colors.warning}>Vädervarning</ThemedText>
                </View>
              ) : null}
            </View>
            <View style={styles.greetingRow}>
              <ThemedText variant="heading">
                Hej, {user?.name?.split(' ')[0] || 'Chaufför'}
              </ThemedText>
              <View
                style={[styles.onlineToggle, { backgroundColor: isOnline ? '#E8F5E9' : '#FEF2F2', borderColor: isOnline ? '#16A34A' : '#DC2626' }]}
                accessibilityRole="text"
                accessibilityLabel={isOnline ? 'Status: Online' : 'Status: Offline'}
                testID="status-online-indicator"
              >
                <View style={[styles.onlineDot, isOnline ? styles.onlineDotActive : styles.onlineDotInactive]} />
                <ThemedText variant="caption" color={isOnline ? '#16A34A' : '#DC2626'} style={styles.onlineLabel}>
                  {isOnline ? 'Online' : 'Offline'}
                </ThemedText>
              </View>
            </View>
          </View>
          <View style={styles.greetingRight}>
            {user?.vehicleRegNo ? (
              <View style={styles.vehicleBadge}>
                <Feather name="truck" size={14} color={Colors.primary} />
                <ThemedText variant="caption" color={Colors.primary}>{user.vehicleRegNo}</ThemedText>
              </View>
            ) : null}
            <View style={styles.topActionButtons}>
              <Pressable
                style={[styles.topActionBtn, { backgroundColor: Colors.secondary }]}
                onPress={() => setCameraModalVisible(true)}
                accessibilityLabel="Foto"
                testID="button-home-camera"
              >
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path d="M9 2L7.17 4H4C2.9 4 2 4.9 2 6v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9z" fill="#FFFFFF" />
                  <Circle cx="12" cy="12" r="3.5" fill={Colors.secondary} />
                  <Circle cx="12" cy="12" r="2" fill="#FFFFFF" />
                </Svg>
              </Pressable>
              <Pressable
                style={[styles.topActionBtn, { backgroundColor: Colors.primary }]}
                onPress={voice.handleVoiceCommand}
                accessibilityLabel="Röstkommando"
                testID="button-home-voice"
              >
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5zm6 6c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" fill="#FFFFFF" />
                </Svg>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Zone 1: Just nu */}
        {hasJustNow ? (
          <View style={styles.section} testID="section-justnu">
            <ThemedText variant="caption" color={Colors.textMuted} style={styles.sectionLabel}>
              JUST NU
            </ThemedText>
            <NextStepCard
              nextStep={nextStep}
              nextOrderDistance={nextOrderDistance}
              navigation={navigation}
              ordersLoading={ordersLoading}
            />
            {nextStep.state === 'action' && nextOrder ? (
              <JobActionBar order={nextOrder} navigation={navigation} />
            ) : null}
            <WorkTimeCard timeSummary={timeSummary} formatWorkTime={formatWorkTime} />
            <TenMinWarningCard
              tenMinWarning={tenMinWarning}
              tenMinWarningDismissed={tenMinWarningDismissed}
              setTenMinWarningDismissed={setTenMinWarningDismissed}
            />
          </View>
        ) : null}

        {/* Zone 2: Idag */}
        {hasIdag ? (
          <View style={styles.section} testID="section-idag">
            <ThemedText variant="caption" color={Colors.textMuted} style={styles.sectionLabel}>
              IDAG
            </ThemedText>
            {taskSummary ? (
              <View style={styles.taskSummaryBadge}>
                <Feather name="clipboard" size={14} color={Colors.primary} />
                <ThemedText variant="caption" color={Colors.primary}>{taskSummary}</ThemedText>
              </View>
            ) : null}
            <OrderPreviewList
              orders={activeOrders}
              ordersLoading={ordersLoading}
              navigation={navigation}
              currentPosition={currentPosition}
              currentOrderId={currentOrderId}
            />
          </View>
        ) : null}

        {/* Zone 3: Notiser */}
        {hasNotices ? (
          <View style={styles.section} testID="section-notiser">
            <ThemedText variant="caption" color={Colors.textMuted} style={styles.sectionLabel}>
              NOTISER
            </ThemedText>
            {contextNudges.map(nudge => {
              const meta = NUDGE_META[nudge.type];
              const onAction = nudge.orderId
                ? () => {
                    triggerHaptic('light');
                    navigation.navigate('OrderDetail', { orderId: nudge.orderId });
                  }
                : meta.opensCamera && nextOrder
                ? () => {
                    triggerHaptic('light');
                    navigation.navigate('CameraCapture', {
                      orderId: nextOrder.id,
                      contextType: 'documentation',
                      contextLabel: 'Dokumentation',
                    });
                  }
                : undefined;
              return (
                <ContextNudgeCard
                  key={nudge.key}
                  icon={meta.icon}
                  iconColor={meta.color}
                  title={nudge.title}
                  body={nudge.body}
                  onAction={onAction}
                  onDismiss={() => dismissNudge(nudge.key)}
                  testID={`nudge-${nudge.type}`}
                />
              );
            })}
            {todoCount > 0 ? (
              <Pressable style={styles.todoRow} onPress={() => navigation.navigate('Todo')} testID="row-home-todos">
                <View style={styles.todoIconCircle}>
                  <Feather name="check-square" size={18} color={Colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="body" style={{ fontFamily: 'Inter_600SemiBold' }}>Egna att-göra</ThemedText>
                  <ThemedText variant="caption" color={Colors.textSecondary}>Personliga påminnelser — separat från hämtlistan</ThemedText>
                </View>
                <View style={styles.todoBadge}>
                  <ThemedText variant="caption" color={Colors.textInverse} style={styles.todoBadgeText}>{todoCount}</ThemedText>
                </View>
                <Feather name="chevron-right" size={18} color={Colors.textMuted} />
              </Pressable>
            ) : null}
            <SyncStatusRow pendingCount={pendingCount} syncBadgeOpacity={syncBadgeOpacity} />
            <CarryOverBanner
              carryOverOrders={carryOverOrders}
              carryOverDismissed={carryOverDismissed}
              setCarryOverDismissed={setCarryOverDismissed}
              carryOverMutation={carryOverMutation}
              carryOverError={carryOverError}
            />
            <BreakSuggestionCard
              breakSuggestion={breakSuggestion}
              breakDismissed={breakDismissed}
              setBreakDismissed={setBreakDismissed}
            />
            <TeamPartnerBanner partner={partner} />
          </View>
        ) : null}
      </ScrollView>

      <CameraContextModal
        visible={cameraModalVisible}
        onClose={() => setCameraModalVisible(false)}
        onSelect={handleContextSelect}
      />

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
        handleVoiceCommand={voice.handleVoiceCommand}
        stopVoiceRecording={voice.stopVoiceRecording}
        retryVoiceCommand={voice.retryVoiceCommand}
        executeVoiceAction={voice.executeVoiceAction}
        setVoiceOverlayVisible={voice.setVoiceOverlayVisible}
        setVoiceError={voice.setVoiceError}
        setOfflineQuickActions={voice.setOfflineQuickActions}
        silenceTimerRef={voice.silenceTimerRef}
        HELP_TEXT={voice.HELP_TEXT}
        tabBarHeight={tabBarHeight}
      />
    </View>
  );
}
