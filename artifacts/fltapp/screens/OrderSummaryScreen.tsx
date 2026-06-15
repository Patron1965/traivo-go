import React, { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import {
  View,
  ScrollView,
  Pressable,
  StyleSheet,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { StatusBadge } from '../components/StatusBadge';
import { Colors, Spacing, BorderRadius, FontSize } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { apiRequest } from '../lib/query-client';
import { offlineQueue } from '../utils/offlineQueue';
import { hapticSuccess, hapticLight } from '../utils/haptics';
import { isTerminalStatus } from '../lib/orderStatus';
import { buildOrderSummaryHtml } from '../lib/report-html';
import { sharePdfFromHtml } from '../lib/export';
import type { Order, SubStep, Deviation, OrderStatus } from '../types';

const COMMENT_MAX_LENGTH = 500;

type PhotoTag = 'fore' | 'under' | 'efter' | 'avvikelse';

interface DocPhoto {
  id: number;
  taskRef: string | null;
  contextLabel: string | null;
  tag: PhotoTag | null;
  clientId: string;
  base64Data: string;
  createdAt: string;
}

const PHOTO_TAG_LABELS: Record<PhotoTag, string> = {
  fore: 'Före',
  under: 'Under',
  efter: 'Efter',
  avvikelse: 'Avvikelse',
};

interface TimeEntry {
  id: number;
  orderId: string;
  driverId: string;
  status: 'travel' | 'on_site' | 'working';
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  createdAt: string;
}

/**
 * Treat a thrown apiRequest error as "should retry later" (offline / transient
 * server error) vs. a hard client error (4xx) that must NOT be silently queued.
 * apiRequest throws a plain Error with no `.status` for network failures.
 */
function isRetryableError(err: any): boolean {
  const status = err?.status;
  return status === undefined || status >= 500;
}

function formatTimeOnSite(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0 min';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) return `${hours} h ${minutes} min`;
  return `${minutes} min`;
}

export function OrderSummaryScreen({ route, navigation }: any) {
  const s = useThemedStyles(createSummaryStyles);
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { orderId } = route.params;
  const orderQueryKey = `/api/mobile/v2/orders/${orderId}`;
  const orderFallbackKey = `/api/mobile/orders/${orderId}`;
  const timeEntriesKey = `/api/mobile/orders/${orderId}/time-entries`;

  const { data: order, isLoading, isError, refetch } = useQuery<Order>({
    queryKey: [orderQueryKey],
    queryFn: async () => {
      try {
        return await apiRequest('GET', `/api/mobile/v2/orders/${orderId}`);
      } catch (e: any) {
        if (e.status === 404 || e.status === 501 || e.status === 500) {
          return await apiRequest('GET', `/api/mobile/orders/${orderId}`);
        }
        throw e;
      }
    },
    staleTime: 30000,
  });

  const { data: timeEntries } = useQuery<TimeEntry[]>({
    queryKey: [timeEntriesKey],
    queryFn: () => apiRequest('GET', `/api/mobile/orders/${orderId}/time-entries`),
    staleTime: 15000,
  });

  const docPhotosKey = `/api/mobile/orders/${orderId}/photos`;
  const { data: docPhotosResp } = useQuery<{ photos: DocPhoto[] }>({
    queryKey: [docPhotosKey],
    queryFn: () => apiRequest('GET', `/api/mobile/orders/${orderId}/photos`),
    staleTime: 15000,
  });

  // Always reflect the latest server truth when returning to this screen.
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: [orderQueryKey] });
      queryClient.invalidateQueries({ queryKey: [timeEntriesKey] });
      queryClient.invalidateQueries({ queryKey: [docPhotosKey] });
    }, [queryClient, orderQueryKey, timeEntriesKey, docPhotosKey]),
  );

  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deviationsExpanded, setDeviationsExpanded] = useState(false);

  // Live 1s ticker, only running while a time entry is still open, so the
  // on-site total keeps climbing while the driver reviews this screen.
  const hasActiveEntry = useMemo(
    () => (timeEntries ?? []).some(e => e.endedAt === null),
    [timeEntries],
  );
  const [nowTick, setNowTick] = useState(Date.now());
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!hasActiveEntry) {
      if (tickRef.current) {
        clearInterval(tickRef.current);
        tickRef.current = null;
      }
      return;
    }
    tickRef.current = setInterval(() => setNowTick(Date.now()), 1000);
    return () => {
      if (tickRef.current) {
        clearInterval(tickRef.current);
        tickRef.current = null;
      }
    };
  }, [hasActiveEntry]);

  const subSteps = useMemo<SubStep[]>(
    () => [...(order?.subSteps ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [order],
  );

  const utfordaCount = subSteps.filter(step => step.completed).length;
  const ejUtfordaCount = subSteps.filter(step => !step.completed).length;
  // "Tillagda" (added in the field) has no dedicated marker in the SubStep data
  // model yet; count any step the backend later flags as field-added. Today this
  // is accurately 0 — it is not inferred from articles/deviations (misleading).
  const tillagdaCount = subSteps.filter(
    step => (step as any).addedInField === true || (step as any).isAdded === true,
  ).length;

  const deviations = useMemo<Deviation[]>(() => order?.deviations ?? [], [order]);
  const photos = useMemo<string[]>(() => order?.photos ?? [], [order]);
  const docPhotos = useMemo<DocPhoto[]>(() => docPhotosResp?.photos ?? [], [docPhotosResp]);

  // Time on site = on_site + working durations (everything except travel), plus
  // live elapsed for any still-open entry.
  const timeOnSiteSeconds = useMemo(() => {
    const entries = timeEntries ?? [];
    return entries.reduce((sum, e) => {
      if (e.status !== 'on_site' && e.status !== 'working') return sum;
      if (e.durationSeconds != null) return sum + e.durationSeconds;
      if (e.endedAt === null) {
        const elapsed = Math.max(0, Math.round((nowTick - new Date(e.startedAt).getTime()) / 1000));
        return sum + elapsed;
      }
      return sum;
    }, 0);
  }, [timeEntries, nowTick]);

  const performer = order?.assigneeName || order?.teamName || '—';
  const isTerminal = order ? isTerminalStatus(order.status) : false;

  const optimisticallyComplete = useCallback(() => {
    const completedAt = new Date().toISOString();
    const patch = (prev?: Order): Order | undefined => {
      if (!prev) return prev;
      return {
        ...prev,
        status: 'utford' as OrderStatus,
        completedAt,
        actualEndTime: completedAt,
      };
    };
    queryClient.setQueryData<Order>([orderQueryKey], patch);
    queryClient.setQueryData<Order>([orderFallbackKey], patch);
  }, [queryClient, orderQueryKey, orderFallbackKey]);

  const revertCompletion = useCallback(
    (prevStatus: OrderStatus) => {
      const restore = (prev?: Order): Order | undefined => {
        if (!prev) return prev;
        return { ...prev, status: prevStatus, completedAt: undefined, actualEndTime: undefined };
      };
      queryClient.setQueryData<Order>([orderQueryKey], restore);
      queryClient.setQueryData<Order>([orderFallbackKey], restore);
    },
    [queryClient, orderQueryKey, orderFallbackKey],
  );

  const invalidateAfterSubmit = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: [orderQueryKey] });
    queryClient.invalidateQueries({ queryKey: ['/api/mobile/my-orders'] });
    queryClient.invalidateQueries({ queryKey: ['/api/mobile/summary'] });
    queryClient.invalidateQueries({ queryKey: [timeEntriesKey] });
    queryClient.invalidateQueries({ queryKey: ['/api/mobile/time-summary'] });
  }, [queryClient, orderQueryKey, timeEntriesKey]);

  const handleSubmit = useCallback(async () => {
    if (!order || isSubmitting || isTerminal) return;
    const prevStatus = order.status;
    const trimmedComment = commentText.trim();

    setIsSubmitting(true);
    hapticSuccess();
    optimisticallyComplete();

    // 1) Persist the closing comment as an order note (best effort, offline-safe).
    if (trimmedComment.length > 0) {
      const noteUrl = `/api/mobile/orders/${orderId}/notes`;
      const noteBody = { text: trimmedComment };
      try {
        await apiRequest('POST', noteUrl, noteBody);
      } catch (e: any) {
        if (isRetryableError(e)) {
          await offlineQueue.add({ method: 'POST', url: noteUrl, body: noteBody });
        }
        // A 4xx on the note must not block completion; the status submit below
        // is the primary action. The note is dropped on hard client errors.
      }
    }

    // 2) Complete the order. Target 'utford' explicitly — this is the
    // "Klarmarkera uppdrag" action, not a single-step quick-advance.
    const statusUrl = `/api/mobile/orders/${orderId}/status`;
    // Skicka med basläget (status + updatedAt) så servern kan upptäcka om någon
    // annan hunnit ändra uppdraget och svara 409 (konfliktlösning).
    const statusBody: {
      status: OrderStatus;
      actualDuration?: number;
      baseStatus?: string;
      baseUpdatedAt?: string;
    } = {
      status: 'utford' as OrderStatus,
      baseStatus: order.status,
      baseUpdatedAt: (order as any).updatedAt,
    };
    if (order.actualStartTime) {
      const startMs = new Date(order.actualStartTime).getTime();
      statusBody.actualDuration = Math.round((Date.now() - startMs) / 60000);
    }

    // Köpost för replay/konflikt. Dedupliceras på method:url och bär basläget så
    // konfliktlösaren kan visa "Behåll mitt / Acceptera ändring / Visa båda".
    const statusAction = {
      method: 'PATCH' as const,
      url: statusUrl,
      body: statusBody,
      dedupeKey: `PATCH:${statusUrl}`,
      metadata: {
        entityType: 'order',
        entityId: String(orderId),
        actionLabel: 'Klarmarkera uppdrag',
        baseSnapshot: { status: order.status, updatedAt: (order as any).updatedAt },
        allowOverride: true,
      },
    };

    try {
      await apiRequest('PATCH', statusUrl, statusBody);
      offlineQueue.processQueue();
      invalidateAfterSubmit();
      Alert.alert('Uppdrag klarmarkerat', `${order.orderNumber} har skickats in.`);
      navigation.goBack();
    } catch (e: any) {
      if (e?.status === 409) {
        // Konflikt online: lämna över till konfliktlösaren i stället för att backa.
        await offlineQueue.addAsConflict(statusAction, e?.body?.conflict);
        Alert.alert(
          'Konflikt upptäckt',
          'Uppdraget har ändrats av någon annan. Välj hur konflikten ska lösas under synksymbolen.',
        );
        navigation.goBack();
      } else if (isRetryableError(e)) {
        await offlineQueue.add(statusAction);
        offlineQueue.processQueue();
        // Deliberately do NOT invalidate here: the PATCH has not been applied
        // server-side yet, so a refetch would overwrite the optimistic 'utford'
        // with stale data. The optimistic cache stays until the queue replays.
        Alert.alert(
          'Sparas offline',
          'Uppdraget klarmarkeras och synkas automatiskt när du är online igen.',
        );
        navigation.goBack();
      } else {
        revertCompletion(prevStatus);
        Alert.alert('Kunde inte skicka in', e?.message ?? 'Försök igen.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    order,
    isSubmitting,
    isTerminal,
    commentText,
    orderId,
    optimisticallyComplete,
    revertCompletion,
    invalidateAfterSubmit,
    navigation,
  ]);

  const toggleDeviations = useCallback(() => {
    if (deviations.length === 0) return;
    hapticLight();
    setDeviationsExpanded(prev => !prev);
  }, [deviations.length]);

  const exportDataRef = useRef({
    order, subSteps, deviations, photos, docPhotos,
    timeOnSiteSeconds, performer, utfordaCount, ejUtfordaCount, tillagdaCount, commentText,
  });
  exportDataRef.current = {
    order, subSteps, deviations, photos, docPhotos,
    timeOnSiteSeconds, performer, utfordaCount, ejUtfordaCount, tillagdaCount, commentText,
  };

  const handleExportPdf = useCallback(async () => {
    const d = exportDataRef.current;
    if (!d.order) return;
    try {
      hapticLight();
      const html = buildOrderSummaryHtml({
        order: d.order,
        subSteps: d.subSteps,
        deviations: d.deviations,
        utfordaCount: d.utfordaCount,
        ejUtfordaCount: d.ejUtfordaCount,
        tillagdaCount: d.tillagdaCount,
        photoUris: d.photos,
        docPhotos: d.docPhotos.map(p => ({ base64Data: p.base64Data, tag: p.tag, contextLabel: p.contextLabel })),
        timeOnSiteText: formatTimeOnSite(d.timeOnSiteSeconds),
        performer: d.performer,
        comment: d.commentText,
        generatedAt: new Date(),
      });
      await sharePdfFromHtml(html, `Orderrapport_${d.order.orderNumber}`);
    } catch {
      Alert.alert('Export misslyckades', 'Kunde inte skapa PDF-rapporten.');
    }
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={handleExportPdf}
          hitSlop={12}
          style={{ paddingHorizontal: Spacing.sm }}
          testID="button-export-order-pdf"
          accessibilityRole="button"
          accessibilityLabel="Exportera orderrapport som PDF"
        >
          <Feather name="share" size={22} color={Colors.primary} />
        </Pressable>
      ),
    });
  }, [navigation, handleExportPdf]);

  if (isLoading && !order) {
    return (
      <View style={[s.container, s.centered]} testID="screen-OrderSummary">
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (isError || !order) {
    return (
      <View style={[s.container, s.centered]} testID="screen-OrderSummary">
        <Feather name="wifi-off" size={32} color={Colors.textMuted} />
        <ThemedText variant="body" color={Colors.textSecondary} style={s.errorText}>
          Kunde inte hämta uppdraget.
        </ThemedText>
        <Pressable style={s.retryBtn} onPress={() => refetch()} testID="button-retry">
          <Feather name="refresh-cw" size={16} color={Colors.primary} />
          <ThemedText variant="body" color={Colors.primary} style={s.retryBtnText}>
            Försök igen
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  const addressLine = [order.address, [order.postalCode, order.city].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      testID="screen-OrderSummary"
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: headerHeight + Spacing.md,
          paddingHorizontal: Spacing.lg,
          paddingBottom: insets.bottom + 160,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header: order no + address + status */}
        <Card>
          <View style={s.headerTopRow}>
            <ThemedText variant="heading" style={s.orderNumber}>
              {order.orderNumber}
            </ThemedText>
            <StatusBadge status={order.status} />
          </View>
          <ThemedText variant="body" color={Colors.textSecondary}>
            {order.customerName}
          </ThemedText>
          {addressLine ? (
            <View style={s.addressRow}>
              <Feather name="map-pin" size={14} color={Colors.textMuted} />
              <ThemedText variant="caption" color={Colors.textMuted} style={s.addressText}>
                {addressLine}
              </ThemedText>
            </View>
          ) : null}
        </Card>

        {/* Task counts */}
        <Card style={s.sectionCard}>
          <ThemedText variant="label" style={s.sectionLabel}>
            Uppgifter
          </ThemedText>
          <View style={s.statRow}>
            <StatTile
              s={s}
              value={utfordaCount}
              label="Utförda"
              color={Colors.success}
              icon="check-circle"
              testID="stat-utforda"
            />
            <StatTile
              s={s}
              value={ejUtfordaCount}
              label="Ej utförda"
              color={ejUtfordaCount > 0 ? Colors.warning : Colors.textMuted}
              icon="circle"
              testID="stat-ej-utforda"
            />
            <StatTile
              s={s}
              value={tillagdaCount}
              label="Tillagda"
              color={Colors.info}
              icon="plus-circle"
              testID="stat-tillagda"
            />
          </View>
        </Card>

        {/* Deviations (tappable for details) */}
        <Pressable
          onPress={toggleDeviations}
          disabled={deviations.length === 0}
          testID="card-deviations"
          accessibilityRole="button"
          accessibilityState={{ expanded: deviationsExpanded }}
        >
          <Card style={s.sectionCard}>
            <View style={s.rowBetween}>
              <View style={s.rowLeft}>
                <Feather
                  name="alert-triangle"
                  size={18}
                  color={deviations.length > 0 ? Colors.danger : Colors.textMuted}
                />
                <ThemedText variant="body" style={s.rowLeftText}>
                  Avvikelser
                </ThemedText>
              </View>
              <View style={s.rowLeft}>
                <View
                  style={[
                    s.countPill,
                    { backgroundColor: deviations.length > 0 ? Colors.danger : Colors.border },
                  ]}
                >
                  <ThemedText variant="caption" color={Colors.textInverse} style={s.countPillText}>
                    {deviations.length}
                  </ThemedText>
                </View>
                {deviations.length > 0 ? (
                  <Feather
                    name={deviationsExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={Colors.textMuted}
                  />
                ) : null}
              </View>
            </View>

            {deviationsExpanded && deviations.length > 0 ? (
              <View style={s.deviationList}>
                {deviations.map((d, idx) => (
                  <View
                    key={String(d.id ?? idx)}
                    style={[s.deviationItem, idx === 0 ? s.deviationItemFirst : null]}
                    testID={`deviation-item-${idx}`}
                  >
                    <ThemedText variant="caption" color={Colors.danger} style={s.deviationCategory}>
                      {d.category || 'Avvikelse'}
                    </ThemedText>
                    {d.description ? (
                      <ThemedText variant="body" color={Colors.textSecondary}>
                        {d.description}
                      </ThemedText>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        </Pressable>

        {/* Photos */}
        <Card style={s.sectionCard}>
          <View style={s.rowBetween}>
            <View style={s.rowLeft}>
              <Feather name="camera" size={18} color={Colors.primary} />
              <ThemedText variant="body" style={s.rowLeftText}>
                Foton
              </ThemedText>
            </View>
            <View style={[s.countPill, { backgroundColor: Colors.primary }]}>
              <ThemedText variant="caption" color={Colors.textInverse} style={s.countPillText}>
                {photos.length}
              </ThemedText>
            </View>
          </View>
          {photos.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.photoGrid}
            >
              {photos.map((uri, idx) => (
                <Image
                  key={`${uri}-${idx}`}
                  source={{ uri }}
                  style={s.photoThumb}
                  testID={`photo-thumb-${idx}`}
                />
              ))}
            </ScrollView>
          ) : (
            <ThemedText variant="caption" color={Colors.textMuted} style={s.emptyHint}>
              Inga foton tillagda
            </ThemedText>
          )}
        </Card>

        {/* Documentation photos (tagged) */}
        {docPhotos.length > 0 ? (
          <Card style={s.sectionCard}>
            <View style={s.rowBetween}>
              <View style={s.rowLeft}>
                <Feather name="image" size={18} color={Colors.secondary} />
                <ThemedText variant="body" style={s.rowLeftText}>
                  Dokumentationsfoton
                </ThemedText>
              </View>
              <View style={[s.countPill, { backgroundColor: Colors.secondary }]}>
                <ThemedText variant="caption" color={Colors.textInverse} style={s.countPillText}>
                  {docPhotos.length}
                </ThemedText>
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.photoGrid}
            >
              {docPhotos.map((p, idx) => (
                <View key={p.clientId ?? p.id} style={s.docPhotoItem}>
                  <Image
                    source={{ uri: `data:image/jpeg;base64,${p.base64Data}` }}
                    style={s.photoThumb}
                    testID={`doc-photo-thumb-${idx}`}
                  />
                  {p.tag ? (
                    <View style={s.docPhotoTagBadge}>
                      <ThemedText variant="caption" color={Colors.textInverse} style={s.docPhotoTagText}>
                        {PHOTO_TAG_LABELS[p.tag]}
                      </ThemedText>
                    </View>
                  ) : null}
                  {p.contextLabel ? (
                    <ThemedText
                      variant="caption"
                      color={Colors.textMuted}
                      style={s.docPhotoCaption}
                      numberOfLines={1}
                    >
                      {p.contextLabel}
                    </ThemedText>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </Card>
        ) : null}

        {/* Time on site + performer */}
        <Card style={s.sectionCard}>
          <View style={s.metaRow}>
            <View style={s.metaItem}>
              <Feather name="clock" size={16} color={Colors.secondary} />
              <ThemedText variant="caption" color={Colors.textMuted}>
                Tid på plats
              </ThemedText>
              <ThemedText variant="subheading" color={Colors.text} testID="text-time-on-site">
                {formatTimeOnSite(timeOnSiteSeconds)}
              </ThemedText>
            </View>
            <View style={s.metaDivider} />
            <View style={s.metaItem}>
              <Feather name="user" size={16} color={Colors.secondary} />
              <ThemedText variant="caption" color={Colors.textMuted}>
                Utförare
              </ThemedText>
              <ThemedText variant="subheading" color={Colors.text} numberOfLines={1}>
                {performer}
              </ThemedText>
            </View>
          </View>
        </Card>

        {/* Editable comment */}
        <Card style={s.sectionCard}>
          <ThemedText variant="label" style={s.sectionLabel}>
            Kommentar
          </ThemedText>
          <TextInput
            style={s.commentInput}
            placeholder="Lägg till en kommentar innan du skickar in…"
            placeholderTextColor={Colors.textMuted}
            value={commentText}
            onChangeText={setCommentText}
            multiline
            maxLength={COMMENT_MAX_LENGTH}
            editable={!isTerminal}
            testID="input-comment"
          />
          <ThemedText variant="caption" color={Colors.textMuted} style={s.charCount}>
            {commentText.length}/{COMMENT_MAX_LENGTH}
          </ThemedText>
        </Card>
      </ScrollView>

      {/* Primary submit */}
      <View style={[s.actionBar, { paddingBottom: insets.bottom + Spacing.sm }]}>
        <Pressable
          style={[s.primaryBtn, isSubmitting || isTerminal ? s.btnDisabled : null]}
          onPress={handleSubmit}
          disabled={isSubmitting || isTerminal}
          testID="button-submit-order"
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={Colors.textInverse} />
          ) : (
            <Feather
              name={isTerminal ? 'check-circle' : 'send'}
              size={18}
              color={Colors.textInverse}
            />
          )}
          <ThemedText variant="body" color={Colors.textInverse} style={s.primaryBtnText}>
            {isTerminal ? 'Uppdraget är klarmarkerat' : 'Skicka in / Klarmarkera uppdrag'}
          </ThemedText>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

interface StatTileProps {
  s: ReturnType<typeof createSummaryStyles>;
  value: number;
  label: string;
  color: string;
  icon: keyof typeof Feather.glyphMap;
  testID?: string;
}

function StatTile({ s, value, label, color, icon, testID }: StatTileProps) {
  return (
    <View style={s.statTile} testID={testID}>
      <Feather name={icon} size={18} color={color} />
      <ThemedText variant="heading" color={color} style={s.statValue}>
        {value}
      </ThemedText>
      <ThemedText variant="caption" color={Colors.textMuted} style={s.statLabel}>
        {label}
      </ThemedText>
    </View>
  );
}

const createSummaryStyles = () =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.md,
      paddingHorizontal: Spacing.xl,
    },
    errorText: {
      textAlign: 'center',
    },
    retryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.lg,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: Colors.primary,
    },
    retryBtnText: {
      fontWeight: '600',
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.sm,
      marginBottom: Spacing.xs,
    },
    orderNumber: {
      flex: 1,
    },
    addressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      marginTop: Spacing.sm,
    },
    addressText: {
      flex: 1,
    },
    sectionCard: {
      marginTop: Spacing.md,
    },
    sectionLabel: {
      marginBottom: Spacing.md,
    },
    statRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    statTile: {
      flex: 1,
      alignItems: 'center',
      gap: Spacing.xs,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
    },
    statValue: {
      lineHeight: FontSize.xxl + 4,
    },
    statLabel: {
      textAlign: 'center',
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    rowLeftText: {
      fontWeight: '600',
    },
    countPill: {
      minWidth: 26,
      height: 26,
      borderRadius: BorderRadius.round,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.sm,
    },
    countPillText: {
      fontWeight: '700',
    },
    deviationList: {
      marginTop: Spacing.md,
    },
    deviationItem: {
      gap: 2,
      paddingTop: Spacing.md,
      borderTopWidth: 1,
      borderTopColor: Colors.border,
    },
    deviationItemFirst: {
      borderTopWidth: 0,
      paddingTop: 0,
    },
    deviationCategory: {
      fontWeight: '700',
      textTransform: 'uppercase',
    },
    photoGrid: {
      gap: Spacing.sm,
      marginTop: Spacing.md,
    },
    photoThumb: {
      width: 72,
      height: 72,
      borderRadius: BorderRadius.md,
      backgroundColor: Colors.border,
    },
    docPhotoItem: {
      width: 72,
      alignItems: 'center',
    },
    docPhotoTagBadge: {
      position: 'absolute',
      top: Spacing.xs,
      left: Spacing.xs,
      paddingHorizontal: Spacing.xs,
      paddingVertical: 2,
      borderRadius: BorderRadius.sm,
      backgroundColor: Colors.secondary,
    },
    docPhotoTagText: {
      fontSize: FontSize.xs,
      fontWeight: '700',
    },
    docPhotoCaption: {
      marginTop: Spacing.xs,
      maxWidth: 72,
      textAlign: 'center',
    },
    emptyHint: {
      marginTop: Spacing.sm,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
    },
    metaItem: {
      flex: 1,
      alignItems: 'center',
      gap: Spacing.xs,
    },
    metaDivider: {
      width: 1,
      backgroundColor: Colors.border,
      marginHorizontal: Spacing.md,
    },
    commentInput: {
      minHeight: 88,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      fontSize: FontSize.md,
      color: Colors.text,
      backgroundColor: Colors.card,
      textAlignVertical: 'top',
    },
    charCount: {
      alignSelf: 'flex-end',
      marginTop: Spacing.xs,
    },
    actionBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.sm,
      backgroundColor: Colors.surface,
      borderTopWidth: 1,
      borderTopColor: Colors.border,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.lg,
      borderRadius: BorderRadius.lg,
      backgroundColor: Colors.primary,
    },
    primaryBtnText: {
      fontWeight: '700',
    },
    btnDisabled: {
      opacity: 0.5,
    },
  });
