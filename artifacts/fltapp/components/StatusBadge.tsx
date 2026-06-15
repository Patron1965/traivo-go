import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { OrderStatus, ORDER_STATUS_LABELS } from '../types';
import { Colors, FontSize, Spacing, BorderRadius, getHighContrast } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';

// Semantic grouping used only in high-contrast mode so every status background
// resolves through the high-contrast palette (the normal-mode pastels below are
// not contrast-safe in direct sunlight).
type StatusGroup = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
const STATUS_GROUPS: Record<string, StatusGroup> = {
  ny: 'neutral', skapad: 'neutral', cancelled: 'neutral',
  planerad: 'info', planerad_pre: 'info', planerad_resurs: 'info',
  planerad_las: 'info', planned: 'info', dispatched: 'info',
  paborjad: 'info', on_site: 'info',
  en_route: 'warning', deferred: 'warning',
  utford: 'success', avslutad: 'success', fakturerad: 'success',
  completed: 'success', in_progress: 'success',
  impossible: 'danger', failed: 'danger',
};

// Colours are resolved inside the component (not at module load) so the getter
// reads reflect the current high-contrast / dark state.
function resolveStatusColors(status: string): { bg: string; text: string } {
  // In high-contrast mode the hand-picked pastels are replaced by the
  // high-contrast semantic tokens (strong, saturated, sunlight-legible).
  if (getHighContrast()) {
    switch (STATUS_GROUPS[status] || 'neutral') {
      case 'success': return { bg: Colors.successLight, text: Colors.success };
      case 'info': return { bg: Colors.infoLight, text: Colors.info };
      case 'warning': return { bg: Colors.warningLight, text: Colors.warning };
      case 'danger': return { bg: Colors.dangerLight, text: Colors.danger };
      default: return { bg: Colors.cardElevated, text: Colors.text };
    }
  }
  const map: Record<string, { bg: string; text: string }> = {
    ny: { bg: '#F2F3F4', text: Colors.statusNy },
    skapad: { bg: '#F2F3F4', text: Colors.statusSkapad },
    planerad: { bg: '#F4ECF7', text: Colors.statusPlanerad },
    planerad_pre: { bg: '#F4ECF7', text: Colors.statusPlaneradPre },
    planerad_resurs: { bg: Colors.infoLight, text: Colors.statusPlaneradResurs },
    planerad_las: { bg: '#FDEBD0', text: Colors.statusPlaneradLas },
    paborjad: { bg: Colors.infoLight, text: Colors.statusPaborjad },
    utford: { bg: Colors.successLight, text: Colors.statusUtford },
    avslutad: { bg: Colors.successLight, text: Colors.statusAvslutad },
    fakturerad: { bg: '#E8F8F5', text: Colors.statusFakturerad },
    impossible: { bg: Colors.dangerLight, text: Colors.statusImpossible },

    planned: { bg: '#F4ECF7', text: Colors.statusPlanned },
    dispatched: { bg: Colors.infoLight, text: Colors.statusDispatched },
    en_route: { bg: '#FFF3E0', text: Colors.statusEnRoute },
    on_site: { bg: '#FDEBD0', text: Colors.statusOnSite },
    in_progress: { bg: Colors.successLight, text: Colors.statusInProgress },
    completed: { bg: Colors.successLight, text: Colors.statusCompleted },
    failed: { bg: Colors.dangerLight, text: Colors.statusFailed },
    cancelled: { bg: '#F2F3F4', text: Colors.statusCancelled },
    deferred: { bg: '#FFF3E0', text: '#E65100' },
  };
  return map[status] || { bg: '#F2F3F4', text: '#95A5A6' };
}

// Per-status icon so meaning is conveyed by shape + text, not colour alone
// (colour-blind safe). Grouped by semantic meaning.
const STATUS_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  ny: 'clock',
  skapad: 'clock',
  planerad: 'calendar',
  planerad_pre: 'calendar',
  planerad_resurs: 'calendar',
  planerad_las: 'calendar',
  planned: 'calendar',
  dispatched: 'send',
  paborjad: 'navigation',
  en_route: 'navigation',
  on_site: 'map-pin',
  in_progress: 'navigation',
  utford: 'check-circle',
  avslutad: 'check-circle',
  fakturerad: 'check-circle',
  completed: 'check-circle',
  impossible: 'alert-triangle',
  failed: 'alert-triangle',
  cancelled: 'x-circle',
  deferred: 'pause-circle',
};

interface StatusBadgeProps {
  status: OrderStatus;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const styles = useThemedStyles(createStyles);
  const colors = resolveStatusColors(status);
  const hc = getHighContrast();
  const label = ORDER_STATUS_LABELS[status] || status;
  const iconName = STATUS_ICONS[status] || 'circle';
  const iconSize = size === 'sm' ? 11 : 13;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Status: ${label}`}
      style={[
        styles.badge,
        { backgroundColor: colors.bg },
        hc ? { borderWidth: 1, borderColor: colors.text } : null,
        size === 'sm' ? styles.small : null,
      ]}
    >
      <Feather name={iconName} size={iconSize} color={colors.text} />
      <Text
        style={[
          styles.text,
          { color: colors.text },
          size === 'sm' ? styles.smallText : null,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const createStyles = () =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.xs,
      borderRadius: BorderRadius.round,
      gap: Spacing.xs,
    },
    small: {
      paddingHorizontal: Spacing.sm,
      paddingVertical: 2,
    },
    text: {
      fontSize: FontSize.sm,
      fontFamily: 'Inter_600SemiBold',
    },
    smallText: {
      fontSize: FontSize.xs,
    },
  });
