import React from 'react';
import { View, Pressable, ScrollView, Linking, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from './ThemedText';
import { Colors, Spacing, BorderRadius } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { openMapNavigation } from '../lib/navigation-links';
import { triggerImpact, ImpactFeedbackStyle } from '../lib/haptics';
import type { Order } from '../types';

interface JobNavigation {
  navigate: (screen: string, params?: Record<string, unknown>) => void;
}

export interface JobAction {
  key: string;
  icon: string;
  label: string;
  color: string;
  bg: string;
  onPress: () => void;
}

/**
 * The unified per-job action set. Used by the Home next-step bar and the Orders
 * list quick-menu so every job exposes the same one-tap functions everywhere.
 * The order detail screen keeps its own phase-gated grid as the detailed view.
 */
export function getJobActions(order: Order, navigation: JobNavigation): JobAction[] {
  const actions: JobAction[] = [];

  const lat = order.taskLatitude ?? order.latitude;
  const lng = order.taskLongitude ?? order.longitude;
  if (lat != null && lng != null && lat !== 0 && lng !== 0) {
    actions.push({
      key: 'navigate',
      icon: 'navigation',
      label: 'Navigera',
      color: Colors.primary,
      bg: Colors.infoLight,
      onPress: () => openMapNavigation(lat, lng, order.customerName || order.address || 'Destination'),
    });
  }

  actions.push({
    key: 'photo',
    icon: 'camera',
    label: 'Foto',
    color: Colors.primaryLight,
    bg: Colors.infoLight,
    onPress: () => navigation.navigate('CameraCapture', { orderId: order.id }),
  });

  actions.push({
    key: 'deviation',
    icon: 'alert-triangle',
    label: 'Avvikelse',
    color: Colors.warning,
    bg: Colors.warningLight,
    onPress: () => navigation.navigate('ReportDeviation', { orderId: order.id }),
  });

  actions.push({
    key: 'inspection',
    icon: 'clipboard',
    label: 'Inspektion',
    color: Colors.secondary,
    bg: Colors.successLight,
    onPress: () => navigation.navigate('Inspection', { orderId: order.id }),
  });

  actions.push({
    key: 'material',
    icon: 'package',
    label: 'Material',
    color: Colors.primary,
    bg: Colors.infoLight,
    onPress: () => navigation.navigate('MaterialLog', { orderId: order.id, articles: order.articles }),
  });

  actions.push({
    key: 'signature',
    icon: 'edit-3',
    label: 'Signatur',
    color: Colors.success,
    bg: Colors.successLight,
    onPress: () => navigation.navigate('Signature', { orderId: order.id }),
  });

  const contactPhone = order.contacts?.find(c => c.phone)?.phone;
  if (contactPhone) {
    const tel = contactPhone.replace(/[\s-]/g, '');
    actions.push({
      key: 'call',
      icon: 'phone',
      label: 'Ring',
      color: Colors.secondary,
      bg: Colors.successLight,
      onPress: () => Linking.openURL(`tel:${tel}`).catch(() => {}),
    });
    actions.push({
      key: 'sms',
      icon: 'message-circle',
      label: 'SMS',
      color: Colors.secondary,
      bg: Colors.successLight,
      onPress: () => Linking.openURL(`sms:${tel}`).catch(() => {}),
    });
  }

  actions.push({
    key: 'ai',
    icon: 'cpu',
    label: 'AI-hjälp',
    color: Colors.primary,
    bg: Colors.infoLight,
    onPress: () => navigation.navigate('AIAssistant', { orderId: order.id }),
  });

  actions.push({
    key: 'open',
    icon: 'arrow-right',
    label: 'Öppna',
    color: Colors.textSecondary,
    bg: Colors.borderLight,
    onPress: () => navigation.navigate('OrderDetail', { orderId: order.id }),
  });

  return actions;
}

/**
 * Horizontal one-tap action bar for a single job. Used on Home under the
 * next-step card.
 */
export function JobActionBar({ order, navigation }: { order: Order; navigation: JobNavigation }) {
  const styles = useThemedStyles(createStyles);
  const actions = getJobActions(order, navigation);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.bar}
      testID="job-action-bar"
    >
      {actions.map(action => (
        <Pressable
          key={action.key}
          style={[styles.chip, { backgroundColor: action.bg }]}
          onPress={() => {
            triggerImpact(ImpactFeedbackStyle.Light);
            action.onPress();
          }}
          testID={`job-action-${action.key}`}
        >
          <Feather name={action.icon as any} size={20} color={action.color} />
          <ThemedText variant="caption" color={action.color} style={styles.chipLabel}>
            {action.label}
          </ThemedText>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const createStyles = () => StyleSheet.create({
  bar: {
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    minWidth: 72,
    gap: 4,
  },
  chipLabel: {
    fontFamily: 'Inter_600SemiBold',
  },
});
