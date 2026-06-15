import React, { useState, useMemo } from 'react';
import { View, ScrollView, Pressable, Share, StyleSheet, Alert } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Colors, Spacing, BorderRadius, FontSize } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { formatDuration } from '../lib/format';
import { apiRequest } from '../lib/query-client';
import { buildDayReportHtml, type DayReportReportData } from '../lib/report-html';
import { sharePdfFromHtml, shareCsv, toCsv, showExportSheet } from '../lib/export';
import { ORDER_STATUS_LABELS, type Order } from '../types';

const FINISHED_STATUSES = ['utford', 'completed', 'avslutad', 'fakturerad'];
const IMPOSSIBLE_STATUSES = ['impossible', 'failed'];
const PLANNED_STATUSES = ['ny', 'skapad', 'planerad', 'planerad_pre', 'planerad_resurs', 'planerad_las', 'planned', 'dispatched', 'deferred'];
const IN_PROGRESS_STATUSES = ['paborjad', 'in_progress', 'on_site', 'en_route'];

function StatusSummaryChip({ label, count, color, testID, active, onPress }: { label: string; count: number; color: string; testID: string; active?: boolean; onPress?: () => void }) {
  const bg = active ? color + '22' : Colors.surface;
  const border = active ? color : Colors.border;
  return (
    <Pressable
      style={[ssc.chip, { backgroundColor: bg, borderColor: border, borderWidth: active ? 2 : 1 }]}
      testID={testID}
      onPress={onPress}
      accessibilityState={{ selected: !!active }}
    >
      <View style={[ssc.dot, { backgroundColor: color }]} />
      <ThemedText variant="caption" color={active ? Colors.text : Colors.textSecondary} style={ssc.label}>{label}</ThemedText>
      <ThemedText variant="label" color={Colors.text} style={ssc.count}>{count}</ThemedText>
    </Pressable>
  );
}

const ssc = StyleSheet.create({
  chip: {
    flex: 1,
    minWidth: 64,
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.md,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  label: { fontSize: 11, textAlign: 'center' },
  count: { fontWeight: '800', fontSize: FontSize.lg },
});

function ProgressCircle({ percentage }: { percentage: number }) {
  const clamp = Math.min(100, Math.max(0, percentage));
  const color = clamp >= 80 ? '#22C55E' : clamp >= 50 ? '#F59E0B' : '#EF4444';
  return (
    <View style={[pc.circle, { borderColor: color + '30' }]}>
      <View style={[pc.fill, { backgroundColor: color + '20' }]}>
        <ThemedText variant="title" color={color} style={pc.text}>
          {clamp}%
        </ThemedText>
      </View>
    </View>
  );
}

const pc = StyleSheet.create({
  circle: { width: 100, height: 100, borderRadius: 50, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  fill: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  text: { fontWeight: '800', fontSize: 28 },
});

function StatBox({ icon, label, value, color }: { icon: string; label: string; value: string; color: string }) {
  return (
    <View style={sb.box}>
      <Feather name={icon as any} size={18} color={color} />
      <ThemedText variant="caption" color={Colors.textSecondary}>{label}</ThemedText>
      <ThemedText variant="label" color={Colors.text} style={sb.value}>{value}</ThemedText>
    </View>
  );
}

const sb = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: Spacing.sm, backgroundColor: Colors.surface, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border },
  value: { fontWeight: '700', fontSize: FontSize.md },
});

function CollapsibleSection({ title, icon, children, defaultOpen, openKey, badge }: { title: string; icon: string; children: React.ReactNode; defaultOpen?: boolean; openKey?: string | number; badge?: string }) {
  const [open, setOpen] = useState(!!defaultOpen);
  React.useEffect(() => {
    if (openKey !== undefined) setOpen(true);
  }, [openKey]);
  const isOpen = open;
  return (
    <Card style={cs.card}>
      <Pressable style={cs.header} onPress={() => setOpen(!open)} testID={`button-section-${title}`}>
        <Feather name={icon as any} size={18} color={Colors.primary} />
        <ThemedText variant="label" color={Colors.text} style={cs.title}>{title}</ThemedText>
        {badge ? (
          <ThemedText variant="caption" color={Colors.textSecondary} style={cs.badge}>{badge}</ThemedText>
        ) : null}
        <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.textMuted} />
      </Pressable>
      {isOpen ? <View style={cs.content}>{children}</View> : null}
    </Card>
  );
}

const cs = StyleSheet.create({
  card: { marginBottom: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, gap: Spacing.sm },
  title: { flex: 1, fontWeight: '600' },
  badge: { marginRight: Spacing.xs },
  content: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.md },
});

function statusIcon(status: string): { name: string; color: string } {
  if (FINISHED_STATUSES.includes(status)) return { name: 'check-circle', color: '#22C55E' };
  if (IMPOSSIBLE_STATUSES.includes(status)) return { name: 'alert-triangle', color: '#EF4444' };
  if (status === 'cancelled') return { name: 'x-circle', color: Colors.textMuted };
  return { name: 'circle', color: '#3B82F6' };
}

export function DayReportScreen() {
  const s = useThemedStyles(createDayReportStyles);
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const today = new Date().toISOString().split('T')[0];
  const [statusFilter, setStatusFilter] = useState<'all' | 'planned' | 'inProgress' | 'finished' | 'failed'>('all');

  const { data: orders } = useQuery<Order[]>({
    queryKey: ['/api/mobile/my-orders', today],
    queryFn: () => apiRequest('GET', `/api/mobile/my-orders?date=${today}`),
  });

  const stats = useMemo(() => {
    if (!orders || orders.length === 0) return null;
    const total = orders.length;
    const finished = orders.filter(o => FINISHED_STATUSES.includes(o.status));
    const impossible = orders.filter(o => IMPOSSIBLE_STATUSES.includes(o.status));
    const remaining = orders.filter(o => !FINISHED_STATUSES.includes(o.status) && !IMPOSSIBLE_STATUSES.includes(o.status) && o.status !== 'cancelled');
    const planned = orders.filter(o => PLANNED_STATUSES.includes(o.status));
    const inProgress = orders.filter(o => IN_PROGRESS_STATUSES.includes(o.status));

    const estimatedMin = orders.reduce((sum, o) => sum + (o.estimatedDuration || o.estimatedMinutes || 0), 0);
    const actualMin = orders.reduce((sum, o) => {
      if (o.actualDuration) return sum + Math.round(o.actualDuration / 60);
      if (FINISHED_STATUSES.includes(o.status) && o.actualStartTime && o.actualEndTime) {
        const diff = new Date(o.actualEndTime).getTime() - new Date(o.actualStartTime).getTime();
        return sum + Math.round(diff / 60000);
      }
      return sum;
    }, 0);

    const photos = orders.reduce((sum, o) => sum + (o.photos?.length || 0), 0);
    const signatures = orders.filter(o => o.signatureUrl).length;

    const typeMap: Record<string, number> = {};
    orders.forEach(o => {
      const type = o.objectType || 'Övrig';
      typeMap[type] = (typeMap[type] || 0) + 1;
    });

    const materials = orders.flatMap(o =>
      (o.articles || []).filter(a => a.quantity && a.quantity > 0).map(a => ({
        orderNumber: o.orderNumber,
        name: a.name,
        quantity: a.quantity || 0,
        unit: a.unit,
      }))
    );

    const percentage = total > 0 ? Math.round((finished.length / total) * 100) : 0;

    return { total, finished, impossible, remaining, planned, inProgress, estimatedMin, actualMin, photos, signatures, typeMap, materials, percentage, orders };
  }, [orders]);

  const shareReport = async () => {
    if (!stats) return;
    const lines = [
      `DAGSRAPPORT — ${new Date().toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}`,
      '',
      `Slutförda: ${stats.finished.length}/${stats.total} (${stats.percentage}%)`,
      stats.impossible.length > 0 ? `Omöjliga: ${stats.impossible.length}` : '',
      stats.remaining.length > 0 ? `Kvar: ${stats.remaining.length}` : '',
      '',
      `Beräknad tid: ${stats.estimatedMin > 0 ? `${stats.estimatedMin} min` : 'Ej angiven'}`,
      `Faktisk tid: ${stats.actualMin > 0 ? `${stats.actualMin} min` : 'Ej registrerad'}`,
      `Foton: ${stats.photos}`,
      `Signaturer: ${stats.signatures}`,
      '',
      '--- JOBB ---',
      ...stats.orders.map(o => {
        const si = statusIcon(o.status);
        const mark = si.name === 'check-circle' ? '\u2713' : si.name === 'alert-triangle' ? '\u2717' : '\u25CB';
        return `${mark} ${o.orderNumber} — ${o.customerName} — ${o.address}`;
      }),
    ].filter(Boolean);
    await Share.share({ message: lines.join('\n') });
  };

  const dateLabel = new Date().toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });

  const buildDayReportData = (): DayReportReportData | null => {
    if (!stats) return null;
    return {
      dateLabel,
      total: stats.total,
      finishedCount: stats.finished.length,
      impossibleCount: stats.impossible.length,
      remainingCount: stats.remaining.length,
      plannedCount: stats.planned.length,
      inProgressCount: stats.inProgress.length,
      percentage: stats.percentage,
      estimatedMin: stats.estimatedMin,
      actualMin: stats.actualMin,
      photos: stats.photos,
      signatures: stats.signatures,
      typeMap: stats.typeMap,
      materials: stats.materials,
      orders: stats.orders.map(o => ({
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        address: o.address,
        statusLabel: ORDER_STATUS_LABELS[o.status] || o.status,
      })),
      generatedAt: new Date(),
    };
  };

  const exportPdf = async () => {
    const data = buildDayReportData();
    if (!data) return;
    try {
      await sharePdfFromHtml(buildDayReportHtml(data), `Dagsrapport_${today}`);
    } catch {
      Alert.alert('Export misslyckades', 'Kunde inte skapa PDF-rapporten.');
    }
  };

  const exportCsv = async () => {
    if (!stats) return;
    const rows = stats.orders.map(o => [
      o.orderNumber,
      o.customerName,
      o.address,
      ORDER_STATUS_LABELS[o.status] || o.status,
    ]);
    try {
      await shareCsv(toCsv(['Ordernr', 'Kund', 'Adress', 'Status'], rows), `Dagsrapport_${today}`);
    } catch {
      Alert.alert('Export misslyckades', 'Kunde inte skapa CSV-filen.');
    }
  };

  const openExportMenu = () => {
    if (!stats) {
      Alert.alert('Inga uppdrag', 'Det finns inga uppdrag att exportera idag.');
      return;
    }
    showExportSheet('Exportera dagsrapport', [
      { label: 'Dela som PDF', onPress: exportPdf },
      { label: 'Exportera CSV (Excel)', onPress: exportCsv },
      { label: 'Dela som text', onPress: shareReport },
    ]);
  };

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.sm, paddingBottom: insets.bottom + Spacing.xl, paddingHorizontal: Spacing.lg }}
      testID="screen-DayReport"
    >
      <View style={s.headerRow}>
        <View>
          <ThemedText variant="title" color={Colors.text}>Dagsrapport</ThemedText>
          <ThemedText variant="caption" color={Colors.textSecondary}>{dateLabel}</ThemedText>
        </View>
        <Pressable style={s.shareBtn} onPress={openExportMenu} testID="button-share-report" accessibilityRole="button" accessibilityLabel="Exportera dagsrapport">
          <Feather name="share-2" size={20} color={Colors.primary} />
        </Pressable>
      </View>

      {!stats ? (
        <View style={s.emptyContainer}>
          <Feather name="file-text" size={48} color={Colors.textMuted} />
          <ThemedText variant="body" color={Colors.textMuted}>Inga uppdrag idag</ThemedText>
        </View>
      ) : (
        <>
          <Card style={s.progressCard}>
            <View style={s.progressRow}>
              <ProgressCircle percentage={stats.percentage} />
              <View style={s.progressInfo}>
                <ThemedText variant="subheading" color={Colors.text} style={{ fontWeight: '700' }}>
                  {stats.finished.length} av {stats.total}
                </ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>uppdrag slutförda</ThemedText>
                {stats.remaining.length > 0 ? (
                  <ThemedText variant="caption" color="#3B82F6">{stats.remaining.length} kvar</ThemedText>
                ) : null}
                {stats.impossible.length > 0 ? (
                  <ThemedText variant="caption" color="#EF4444">{stats.impossible.length} omöjliga</ThemedText>
                ) : null}
              </View>
            </View>
          </Card>

          <Card style={s.statusCard}>
            <View style={s.statusCardHeader}>
              <Feather name="bar-chart-2" size={16} color={Colors.primary} />
              <ThemedText variant="label" color={Colors.text} style={s.statusCardTitle}>Status</ThemedText>
            </View>
            <View style={s.statusChipsRow}>
              <StatusSummaryChip label="Alla" count={stats.total} color={Colors.textMuted} testID="chip-status-all" active={statusFilter === 'all'} onPress={() => setStatusFilter('all')} />
              <StatusSummaryChip label="Plan" count={stats.planned.length} color={Colors.statusPlanerad} testID="chip-status-planned" active={statusFilter === 'planned'} onPress={() => setStatusFilter(statusFilter === 'planned' ? 'all' : 'planned')} />
              <StatusSummaryChip label="Pågår" count={stats.inProgress.length} color={Colors.statusPaborjad} testID="chip-status-in-progress" active={statusFilter === 'inProgress'} onPress={() => setStatusFilter(statusFilter === 'inProgress' ? 'all' : 'inProgress')} />
              <StatusSummaryChip label="Klar" count={stats.finished.length} color={Colors.statusCompleted} testID="chip-status-finished" active={statusFilter === 'finished'} onPress={() => setStatusFilter(statusFilter === 'finished' ? 'all' : 'finished')} />
              <StatusSummaryChip label="Misslyckad" count={stats.impossible.length} color={Colors.statusFailed} testID="chip-status-failed" active={statusFilter === 'failed'} onPress={() => setStatusFilter(statusFilter === 'failed' ? 'all' : 'failed')} />
            </View>
          </Card>

          <View style={s.statsGrid}>
            <StatBox icon="clock" label="Beräknad" value={stats.estimatedMin > 0 ? `${stats.estimatedMin} min` : '–'} color="#3B82F6" />
            <StatBox icon="activity" label="Faktisk" value={stats.actualMin > 0 ? `${stats.actualMin} min` : '–'} color="#22C55E" />
            <StatBox icon="camera" label="Foton" value={`${stats.photos}`} color="#8B5CF6" />
            <StatBox icon="edit-3" label="Signaturer" value={`${stats.signatures}`} color="#F59E0B" />
          </View>

          <CollapsibleSection title="Jobbtyper" icon="trending-up">
            {Object.entries(stats.typeMap).map(([type, count]) => (
              <View key={type} style={s.listRow}>
                <ThemedText variant="body" color={Colors.text} style={{ flex: 1 }}>{type}</ThemedText>
                <ThemedText variant="label" color={Colors.primary} style={{ fontWeight: '700' }}>{count}</ThemedText>
              </View>
            ))}
          </CollapsibleSection>

          {stats.materials.length > 0 ? (
            <CollapsibleSection title="Material" icon="package">
              {stats.materials.map((m, i) => (
                <View key={`${m.orderNumber}-${m.name}-${i}`} style={s.listRow}>
                  <View style={{ flex: 1 }}>
                    <ThemedText variant="body" color={Colors.text}>{m.name}</ThemedText>
                    <ThemedText variant="caption" color={Colors.textMuted}>{m.orderNumber}</ThemedText>
                  </View>
                  <ThemedText variant="label" color={Colors.text}>{m.quantity} {m.unit}</ThemedText>
                </View>
              ))}
            </CollapsibleSection>
          ) : null}

          <CollapsibleSection
            title="Alla jobb"
            icon="file-text"
            openKey={statusFilter === 'all' ? undefined : statusFilter}
            badge={statusFilter === 'all' ? undefined : `${
              statusFilter === 'planned' ? stats.planned.length :
              statusFilter === 'inProgress' ? stats.inProgress.length :
              statusFilter === 'finished' ? stats.finished.length :
              stats.impossible.length
            } av ${stats.total}`}
          >
            {(statusFilter === 'all' ? stats.orders :
              statusFilter === 'planned' ? stats.planned :
              statusFilter === 'inProgress' ? stats.inProgress :
              statusFilter === 'finished' ? stats.finished :
              stats.impossible
            ).map(o => {
              const si = statusIcon(o.status);
              return (
                <View key={o.id} style={s.jobRow}>
                  <Feather name={si.name as any} size={18} color={si.color} />
                  <View style={{ flex: 1 }}>
                    <ThemedText variant="body" color={Colors.text} numberOfLines={1}>
                      {o.orderNumber} — {o.customerName}
                    </ThemedText>
                    <ThemedText variant="caption" color={Colors.textMuted} numberOfLines={1}>{o.address}</ThemedText>
                  </View>
                  <View style={s.jobBadges}>
                    {o.photos?.length > 0 ? <Feather name="camera" size={12} color={Colors.textMuted} /> : null}
                    {o.signatureUrl ? <Feather name="edit-3" size={12} color={Colors.textMuted} /> : null}
                  </View>
                </View>
              );
            })}
          </CollapsibleSection>

          {stats.finished.length >= 1 ? (
            <Pressable
              style={s.routeFeedbackCta}
              onPress={() => navigation.navigate('RouteFeedback')}
              testID="button-rate-route"
            >
              <View style={s.routeFeedbackIcon}>
                <Feather name="star" size={20} color={Colors.warning} />
              </View>
              <View style={{ flex: 1 }}>
                <ThemedText variant="label" color={Colors.text} style={{ fontWeight: '700' }}>
                  Betygsätt dagens rutt
                </ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>
                  Hjälp oss förbättra framtida ruttplanering
                </ThemedText>
              </View>
              <Feather name="chevron-right" size={20} color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const createDayReportStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
  },
  shareBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.xxxl * 2,
  },
  progressCard: {
    marginBottom: Spacing.md,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  progressInfo: {
    flex: 1,
    gap: 4,
  },
  statusCard: {
    marginBottom: Spacing.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  statusCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  statusCardTitle: {
    fontWeight: '600',
  },
  statusChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  jobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  jobBadges: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  routeFeedbackCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.warning + '40',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginTop: Spacing.lg,
  },
  routeFeedbackIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF8E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
