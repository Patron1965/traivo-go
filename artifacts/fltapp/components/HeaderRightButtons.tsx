import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Spacing } from '../constants/theme';
import { NotificationBellButton } from './NotificationBellButton';
import { ThemeToggleButton } from './ThemeToggleButton';

export function HeaderRightButtons() {
  return (
    <View style={styles.group}>
      <ThemeToggleButton />
      <NotificationBellButton />
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
});
