import React, { useEffect, useState } from 'react';
import { Modal, View, StyleSheet, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from './ThemedText';
import { Colors, Spacing, BorderRadius } from '../constants/theme';
import { useThemeColors } from '../context/BrandingContext';
import { offlineQueue, type QueuedAction } from '../utils/offlineQueue';

function formatWhen(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('sv-SE', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

function statusOf(snap: any): string {
  if (snap && typeof snap === 'object' && snap.status != null) return String(snap.status);
  return '—';
}

/**
 * Global konfliktlösare. Lyssnar på offlineQueue och visar en modal när en köad
 * åtgärd fått HTTP 409. Erbjuder "Behåll mitt" / "Acceptera ändring" / "Visa båda".
 * Konfliktposter släpps aldrig tyst — de ligger kvar tills användaren väljer.
 */
export function OfflineConflictResolver() {
  useThemeColors();
  const [conflicts, setConflicts] = useState<QueuedAction[]>(() => offlineQueue.getConflicts());
  const [showBoth, setShowBoth] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => offlineQueue.subscribeConflict(setConflicts), []);

  const current = conflicts[0];

  // Återställ jämförelsevyn när vi går vidare till nästa konflikt.
  useEffect(() => { setShowBoth(false); }, [current?.id]);

  if (!current) return null;

  const conflict = current.conflict;
  const title = current.metadata?.actionLabel
    ? `Konflikt: ${current.metadata.actionLabel}`
    : 'Konflikt upptäckt';
  const reason = conflict?.reason ?? 'Uppdraget har ändrats sedan din ändring.';
  const allowOverride = current.metadata?.allowOverride !== false;

  const resolve = async (resolution: 'keepMine' | 'acceptTheirs') => {
    if (busy) return;
    setBusy(true);
    try {
      await offlineQueue.resolveConflict(current.id, resolution);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Feather name="alert-triangle" size={20} color={Colors.warning} />
            <ThemedText variant="subheading" style={styles.title}>{title}</ThemedText>
          </View>

          <ThemedText variant="body" color={Colors.textSecondary} style={styles.reason}>
            {reason}
          </ThemedText>

          {conflicts.length > 1 && (
            <ThemedText variant="caption" color={Colors.textSecondary} style={styles.count}>
              {conflicts.length} konflikter att lösa
            </ThemedText>
          )}

          {showBoth && (
            <View style={styles.compare}>
              <View style={styles.compareCol}>
                <ThemedText variant="caption" color={Colors.textSecondary}>Serverns version</ThemedText>
                <ThemedText variant="body" style={styles.compareVal}>{statusOf(conflict?.server)}</ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>
                  Ändrad {formatWhen(conflict?.server?.updatedAt)}
                </ThemedText>
              </View>
              <View style={styles.compareDivider} />
              <View style={styles.compareCol}>
                <ThemedText variant="caption" color={Colors.textSecondary}>Min version</ThemedText>
                <ThemedText variant="body" style={styles.compareVal}>{statusOf(conflict?.mine)}</ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>
                  Bas {formatWhen(conflict?.base?.updatedAt)}
                </ThemedText>
              </View>
            </View>
          )}

          <View style={styles.actions}>
            {allowOverride && (
              <Pressable
                style={[styles.btn, styles.btnPrimary, busy && styles.btnDisabled]}
                disabled={busy}
                onPress={() => resolve('keepMine')}
                accessibilityRole="button"
                accessibilityLabel="Behåll mitt"
              >
                <ThemedText variant="body" color={Colors.textInverse} style={styles.btnText}>
                  Behåll mitt
                </ThemedText>
              </Pressable>
            )}
            <Pressable
              style={[styles.btn, styles.btnSecondary, busy && styles.btnDisabled]}
              disabled={busy}
              onPress={() => resolve('acceptTheirs')}
              accessibilityRole="button"
              accessibilityLabel="Acceptera ändring"
            >
              <ThemedText variant="body" style={styles.btnText}>Acceptera ändring</ThemedText>
            </Pressable>
            <Pressable
              style={styles.btnGhost}
              onPress={() => setShowBoth(v => !v)}
              accessibilityRole="button"
              accessibilityLabel={showBoth ? 'Dölj jämförelse' : 'Visa båda'}
            >
              <ThemedText variant="body" color={Colors.primary} style={styles.btnText}>
                {showBoth ? 'Dölj' : 'Visa båda'}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
  },
  reason: {
    lineHeight: 20,
  },
  count: {
    marginTop: -Spacing.xs,
  },
  compare: {
    flexDirection: 'row',
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  compareCol: {
    flex: 1,
    gap: 4,
  },
  compareVal: {
    fontWeight: '600',
  },
  compareDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  btn: {
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  btnPrimary: {
    backgroundColor: Colors.primary,
  },
  btnSecondary: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  btnGhost: {
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  btnDisabled: {
    opacity: 0.5,
  },
  btnText: {
    fontWeight: '600',
  },
});
