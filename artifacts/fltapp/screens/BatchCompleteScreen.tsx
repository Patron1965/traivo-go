import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  Modal,
  TextInput,
  Alert,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from '../components/ThemedText';
import { Colors, Spacing, BorderRadius, FontSize } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { apiRequest } from '../lib/query-client';
import { offlineQueue } from '../utils/offlineQueue';
import { hapticLight, hapticSuccess } from '../utils/haptics';
import type { Order, SubStep } from '../types';

const NOTE_MAX_LENGTH = 500;
const UNDO_WINDOW_MS = 5000;

interface UndoState {
  stepIds: string[];
  expiresAt: number;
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

export function BatchCompleteScreen({ route, navigation }: any) {
  const s = useThemedStyles(createBatchStyles);
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { orderId } = route.params;
  const orderQueryKey = `/api/mobile/v2/orders/${orderId}`;

  const { data: order, isLoading } = useQuery<Order>({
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

  // Always reflect the latest server truth when returning to this screen.
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: [orderQueryKey] });
    }, [queryClient, orderQueryKey]),
  );

  const subSteps = useMemo<SubStep[]>(
    () => [...(order?.subSteps ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [order],
  );
  const completedCount = subSteps.filter(s => s.completed).length;
  const total = subSteps.length;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [quantityModalVisible, setQuantityModalVisible] = useState(false);
  const [quantityText, setQuantityText] = useState('');
  const [commentModalVisible, setCommentModalVisible] = useState(false);
  const [commentText, setCommentText] = useState('');

  // Auto-dismiss the undo toast after the window elapses.
  useEffect(() => {
    if (!undoState) return;
    const remaining = Math.max(0, undoState.expiresAt - Date.now());
    const timer = setTimeout(() => setUndoState(null), remaining);
    return () => clearTimeout(timer);
  }, [undoState]);

  const toggleSelect = useCallback((id: string) => {
    hapticLight();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    hapticLight();
    setSelectedIds(new Set(subSteps.map(s => String(s.id))));
  }, [subSteps]);

  const selectIncomplete = useCallback(() => {
    hapticLight();
    setSelectedIds(new Set(subSteps.filter(s => !s.completed).map(s => String(s.id))));
  }, [subSteps]);

  const clearSelection = useCallback(() => {
    hapticLight();
    setSelectedIds(new Set());
  }, []);

  const setStepsCompleted = useCallback(
    (ids: Set<string>, completed: boolean) => {
      queryClient.setQueryData<Order>([orderQueryKey], prev => {
        if (!prev?.subSteps) return prev;
        return {
          ...prev,
          subSteps: prev.subSteps.map(step =>
            ids.has(String(step.id)) ? { ...step, completed } : step,
          ),
        };
      });
    },
    [queryClient, orderQueryKey],
  );

  /**
   * Optimistically flip the given substeps, then persist each via an idempotent
   * PATCH. Offline / 5xx are queued for replay (PATCH {completed} is idempotent
   * so duplicate replays are safe); 4xx is surfaced and reverted, never queued.
   * Returns the ids that were applied (succeeded online or safely queued) so the
   * caller can scope follow-ups (e.g. the undo window) to real successes only.
   */
  const applyCompletion = useCallback(
    async (ids: string[], completed: boolean): Promise<{ applied: string[] }> => {
      if (ids.length === 0) return { applied: [] };
      setStepsCompleted(new Set(ids), completed);
      const hardFailures: string[] = [];
      await Promise.all(
        ids.map(async id => {
          const url = `/api/mobile/orders/${orderId}/substeps/${id}`;
          try {
            await apiRequest('PATCH', url, { completed });
          } catch (e: any) {
            if (isRetryableError(e)) {
              await offlineQueue.add({ method: 'PATCH', url, body: { completed } });
            } else {
              hardFailures.push(id);
            }
          }
        }),
      );
      const failed = new Set(hardFailures);
      if (hardFailures.length > 0) {
        setStepsCompleted(failed, !completed);
        Alert.alert(
          'Vissa delsteg kunde inte uppdateras',
          `${hardFailures.length} delsteg misslyckades. Försök igen.`,
        );
      }
      offlineQueue.processQueue();
      return { applied: ids.filter(id => !failed.has(id)) };
    },
    [orderId, setStepsCompleted],
  );

  const handleBatchComplete = useCallback(async () => {
    const toComplete = subSteps
      .filter(s => selectedIds.has(String(s.id)) && !s.completed)
      .map(s => String(s.id));
    if (toComplete.length === 0) return;
    setIsSubmitting(true);
    hapticSuccess();
    try {
      const { applied } = await applyCompletion(toComplete, true);
      setSelectedIds(new Set());
      // Only offer undo for steps we actually flipped, not 4xx hard failures.
      if (applied.length > 0) {
        setUndoState({ stepIds: applied, expiresAt: Date.now() + UNDO_WINDOW_MS });
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [subSteps, selectedIds, applyCompletion]);

  const handleUndo = useCallback(async () => {
    const ids = undoState?.stepIds ?? [];
    setUndoState(null);
    if (ids.length === 0) return;
    hapticLight();
    await applyCompletion(ids, false);
  }, [undoState, applyCompletion]);

  const submitNote = useCallback(
    async (text: string) => {
      const url = `/api/mobile/orders/${orderId}/notes`;
      try {
        await apiRequest('POST', url, { text });
        hapticSuccess();
        queryClient.invalidateQueries({ queryKey: [orderQueryKey] });
      } catch (e: any) {
        if (isRetryableError(e)) {
          await offlineQueue.add({ method: 'POST', url, body: { text } });
          offlineQueue.processQueue();
          Alert.alert('Sparas offline', 'Anteckningen synkas när du är online igen.');
        } else {
          Alert.alert('Kunde inte spara', e?.message ?? 'Försök igen.');
        }
      }
    },
    [orderId, queryClient, orderQueryKey],
  );

  const handleQuantitySubmit = useCallback(() => {
    const qty = parseInt(quantityText.trim(), 10);
    if (!Number.isFinite(qty) || qty <= 0) {
      Alert.alert('Ogiltigt antal', 'Ange ett heltal större än 0.');
      return;
    }
    const selected = subSteps.filter(s => selectedIds.has(String(s.id)));
    if (selected.length === 0) return;
    const names = selected.map(s => s.name).slice(0, 20).join(', ');
    const text = `Masskvittering antal: ${qty} för ${selected.length} delsteg: ${names}`.slice(
      0,
      NOTE_MAX_LENGTH,
    );
    setQuantityModalVisible(false);
    setQuantityText('');
    submitNote(text);
  }, [quantityText, subSteps, selectedIds, submitNote]);

  const handleCommentSubmit = useCallback(() => {
    const trimmed = commentText.trim();
    if (!trimmed) return;
    const selected = subSteps.filter(s => selectedIds.has(String(s.id)));
    const prefix =
      selected.length > 0 ? `Kommentar för ${selected.length} delsteg: ` : 'Kommentar: ';
    const text = (prefix + trimmed).slice(0, NOTE_MAX_LENGTH);
    setCommentModalVisible(false);
    setCommentText('');
    submitNote(text);
  }, [commentText, subSteps, selectedIds, submitNote]);

  const handleDeviation = useCallback(() => {
    navigation.navigate('ReportDeviation', { orderId });
  }, [navigation, orderId]);

  const selectedCount = selectedIds.size;
  const hasSelection = selectedCount > 0;
  const allSelected = total > 0 && selectedCount === total;
  const progressPct = total > 0 ? (completedCount / total) * 100 : 0;

  const renderItem = useCallback(
    ({ item }: { item: SubStep }) => {
      const id = String(item.id);
      const selected = selectedIds.has(id);
      return (
        <Pressable
          style={[s.row, selected ? s.rowSelected : null]}
          onPress={() => toggleSelect(id)}
          testID={`batch-row-${id}`}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }}
        >
          <View style={[s.checkbox, selected ? s.checkboxChecked : null]}>
            {selected ? <Feather name="check" size={14} color={Colors.textInverse} /> : null}
          </View>
          <View style={s.rowInfo}>
            <ThemedText
              variant="body"
              color={item.completed ? Colors.textMuted : Colors.text}
              style={item.completed ? s.rowTextDone : undefined}
              numberOfLines={2}
            >
              {item.name}
            </ThemedText>
            {item.articleName ? (
              <ThemedText variant="caption" color={Colors.textMuted} numberOfLines={1}>
                {item.articleName}
              </ThemedText>
            ) : null}
          </View>
          {item.completed ? (
            <View style={s.doneBadge}>
              <Feather name="check-circle" size={16} color={Colors.success} />
              <ThemedText variant="caption" color={Colors.success}>
                Klar
              </ThemedText>
            </View>
          ) : null}
        </Pressable>
      );
    },
    [s, selectedIds, toggleSelect],
  );

  if (isLoading) {
    return (
      <View style={[s.container, s.centered]} testID="screen-BatchComplete">
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={s.container} testID="screen-BatchComplete">
      <View style={[s.headerSection, { paddingTop: headerHeight + Spacing.md }]}>
        <View style={s.progressRow}>
          <ThemedText variant="label">Klara</ThemedText>
          <ThemedText variant="caption" color={Colors.secondary}>
            {completedCount}/{total}
          </ThemedText>
        </View>
        <View style={s.progressBarBg}>
          <View style={[s.progressBarFill, { width: `${progressPct}%` }]} />
        </View>

        <View style={s.selectRow}>
          <Pressable
            style={s.selectChip}
            onPress={allSelected ? clearSelection : selectAll}
            testID="button-select-all"
          >
            <Feather
              name={allSelected ? 'square' : 'check-square'}
              size={14}
              color={Colors.primary}
            />
            <ThemedText variant="caption" color={Colors.primary}>
              {allSelected ? 'Avmarkera alla' : 'Markera alla'}
            </ThemedText>
          </Pressable>
          <Pressable style={s.selectChip} onPress={selectIncomplete} testID="button-select-incomplete">
            <Feather name="circle" size={14} color={Colors.primary} />
            <ThemedText variant="caption" color={Colors.primary}>
              Markera ej klara
            </ThemedText>
          </Pressable>
          <View style={s.counterPill}>
            <ThemedText variant="caption" color={Colors.textInverse}>
              Markerade: {selectedCount}
            </ThemedText>
          </View>
        </View>
      </View>

      {total === 0 ? (
        <View style={s.emptyContainer}>
          <Feather name="check-circle" size={48} color={Colors.textMuted} />
          <ThemedText variant="body" color={Colors.textMuted} style={s.emptyText}>
            Inga delsteg att kvittera
          </ThemedText>
        </View>
      ) : (
        <FlashList
          data={subSteps}
          renderItem={renderItem}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: Spacing.lg,
            paddingBottom: insets.bottom + 220,
          }}
        />
      )}

      {undoState ? (
        <View style={[s.toast, { bottom: insets.bottom + 180 }]} testID="undo-toast">
          <ThemedText variant="caption" color={Colors.textInverse} style={s.toastText}>
            {undoState.stepIds.length} delsteg kvitterade
          </ThemedText>
          <Pressable onPress={handleUndo} hitSlop={8} testID="button-undo">
            <ThemedText variant="caption" color={Colors.accentLight} style={s.toastAction}>
              Ångra
            </ThemedText>
          </Pressable>
        </View>
      ) : null}

      <View style={[s.actionBar, { paddingBottom: insets.bottom + Spacing.sm }]}>
        <Pressable
          style={[s.primaryBtn, !hasSelection || isSubmitting ? s.btnDisabled : null]}
          onPress={handleBatchComplete}
          disabled={!hasSelection || isSubmitting}
          testID="button-batch-complete"
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={Colors.textInverse} />
          ) : (
            <Feather name="check-circle" size={18} color={Colors.textInverse} />
          )}
          <ThemedText variant="body" color={Colors.textInverse} style={s.primaryBtnText}>
            Kvittera markerade klara
          </ThemedText>
        </Pressable>

        <View style={s.secondaryRow}>
          <Pressable
            style={[s.secondaryBtn, !hasSelection ? s.btnDisabled : null]}
            onPress={() => setQuantityModalVisible(true)}
            disabled={!hasSelection}
            testID="button-set-quantity"
          >
            <Feather name="hash" size={16} color={Colors.primary} />
            <ThemedText variant="caption" color={Colors.primary} style={s.secondaryBtnText}>
              Sätt antal
            </ThemedText>
          </Pressable>
          <Pressable
            style={s.secondaryBtn}
            onPress={() => setCommentModalVisible(true)}
            testID="button-add-comment"
          >
            <Feather name="message-square" size={16} color={Colors.primary} />
            <ThemedText variant="caption" color={Colors.primary} style={s.secondaryBtnText}>
              Kommentar
            </ThemedText>
          </Pressable>
          <Pressable style={s.secondaryBtn} onPress={handleDeviation} testID="button-report-deviation">
            <Feather name="alert-triangle" size={16} color={Colors.danger} />
            <ThemedText variant="caption" color={Colors.danger} style={s.secondaryBtnText}>
              Avvikelse
            </ThemedText>
          </Pressable>
        </View>
      </View>

      <InputDialog
        visible={quantityModalVisible}
        title="Sätt antal på markerade"
        description={`Anges som anteckning för ${selectedCount} markerade delsteg.`}
        placeholder="Antal"
        keyboardType="number-pad"
        value={quantityText}
        onChangeText={setQuantityText}
        onCancel={() => {
          setQuantityModalVisible(false);
          setQuantityText('');
        }}
        onSubmit={handleQuantitySubmit}
        styles={s}
      />

      <InputDialog
        visible={commentModalVisible}
        title="Lägg till kommentar"
        description={
          selectedCount > 0
            ? `Sparas som anteckning för ${selectedCount} markerade delsteg.`
            : 'Sparas som anteckning på uppdraget.'
        }
        placeholder="Skriv en kommentar..."
        multiline
        value={commentText}
        onChangeText={setCommentText}
        maxLength={NOTE_MAX_LENGTH}
        onCancel={() => {
          setCommentModalVisible(false);
          setCommentText('');
        }}
        onSubmit={handleCommentSubmit}
        styles={s}
      />
    </View>
  );
}

interface InputDialogProps {
  visible: boolean;
  title: string;
  description?: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
  multiline?: boolean;
  keyboardType?: 'default' | 'number-pad';
  maxLength?: number;
  styles: ReturnType<typeof createBatchStyles>;
}

function InputDialog({
  visible,
  title,
  description,
  placeholder,
  value,
  onChangeText,
  onCancel,
  onSubmit,
  multiline,
  keyboardType = 'default',
  maxLength,
  styles: s,
}: InputDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={s.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.modalCard}>
          <ThemedText variant="subheading">{title}</ThemedText>
          {description ? (
            <ThemedText variant="caption" color={Colors.textMuted} style={s.modalDescription}>
              {description}
            </ThemedText>
          ) : null}
          <TextInput
            style={[s.modalInput, multiline ? s.modalInputMultiline : null]}
            placeholder={placeholder}
            placeholderTextColor={Colors.textMuted}
            value={value}
            onChangeText={onChangeText}
            keyboardType={keyboardType}
            multiline={multiline}
            maxLength={maxLength}
            autoFocus
            testID="dialog-input"
          />
          <View style={s.modalActions}>
            <Pressable style={s.modalCancel} onPress={onCancel} testID="dialog-cancel">
              <ThemedText variant="body" color={Colors.textSecondary}>
                Avbryt
              </ThemedText>
            </Pressable>
            <Pressable style={s.modalConfirm} onPress={onSubmit} testID="dialog-confirm">
              <ThemedText variant="body" color={Colors.textInverse}>
                Spara
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createBatchStyles = () =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerSection: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: Spacing.md,
      backgroundColor: Colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: Colors.border,
    },
    progressRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing.xs,
    },
    progressBarBg: {
      height: 6,
      borderRadius: BorderRadius.round,
      backgroundColor: Colors.border,
      overflow: 'hidden',
    },
    progressBarFill: {
      height: 6,
      borderRadius: BorderRadius.round,
      backgroundColor: Colors.secondary,
    },
    selectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginTop: Spacing.md,
      flexWrap: 'wrap',
    },
    selectChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      paddingVertical: Spacing.xs,
      paddingHorizontal: Spacing.sm,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: Colors.border,
      backgroundColor: Colors.card,
    },
    counterPill: {
      marginLeft: 'auto',
      paddingVertical: Spacing.xs,
      paddingHorizontal: Spacing.md,
      borderRadius: BorderRadius.round,
      backgroundColor: Colors.primary,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.md,
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
      marginTop: Spacing.sm,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: Colors.border,
      backgroundColor: Colors.card,
    },
    rowSelected: {
      borderColor: Colors.primary,
      backgroundColor: Colors.cardElevated,
    },
    checkbox: {
      width: 26,
      height: 26,
      borderRadius: BorderRadius.sm,
      borderWidth: 2,
      borderColor: Colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: Colors.primary,
      borderColor: Colors.primary,
    },
    rowInfo: {
      flex: 1,
      gap: 2,
    },
    rowTextDone: {
      textDecorationLine: 'line-through',
    },
    doneBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.md,
    },
    emptyText: {
      fontWeight: '600',
    },
    toast: {
      position: 'absolute',
      left: Spacing.lg,
      right: Spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.lg,
      borderRadius: BorderRadius.lg,
      backgroundColor: Colors.text,
    },
    toastText: {
      flex: 1,
    },
    toastAction: {
      fontWeight: '700',
      textTransform: 'uppercase',
    },
    actionBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.md,
      backgroundColor: Colors.surface,
      borderTopWidth: 1,
      borderTopColor: Colors.border,
      gap: Spacing.sm,
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.lg,
      backgroundColor: Colors.success,
    },
    primaryBtnText: {
      fontWeight: '700',
    },
    secondaryRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
    },
    secondaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xs,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: Colors.border,
      backgroundColor: Colors.card,
    },
    secondaryBtnText: {
      fontWeight: '600',
    },
    btnDisabled: {
      opacity: 0.4,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: Colors.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.xl,
    },
    modalCard: {
      width: '100%',
      borderRadius: BorderRadius.xl,
      backgroundColor: Colors.surface,
      padding: Spacing.xl,
      gap: Spacing.md,
    },
    modalDescription: {
      marginTop: -Spacing.xs,
    },
    modalInput: {
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      fontSize: FontSize.md,
      fontFamily: 'Inter_400Regular',
      color: Colors.text,
      backgroundColor: Colors.background,
    },
    modalInputMultiline: {
      minHeight: 96,
      textAlignVertical: 'top',
    },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: Spacing.sm,
    },
    modalCancel: {
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.lg,
      borderRadius: BorderRadius.lg,
    },
    modalConfirm: {
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.xl,
      borderRadius: BorderRadius.lg,
      backgroundColor: Colors.primary,
    },
  });
