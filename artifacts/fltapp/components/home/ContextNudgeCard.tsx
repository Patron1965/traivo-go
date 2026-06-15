import React from 'react';
import { View, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from '../ThemedText';
import { Card } from '../Card';
import { Colors } from '../../constants/theme';
import { createHomeStyles } from '../../screens/HomeScreen.styles';
import { useThemedStyles } from '../../context/BrandingContext';

interface ContextNudgeCardProps {
  icon: React.ComponentProps<typeof Feather>['name'];
  iconColor?: string;
  title: string;
  body: string;
  onAction?: () => void;
  onDismiss: () => void;
  testID?: string;
}

export function ContextNudgeCard({
  icon,
  iconColor = Colors.primary,
  title,
  body,
  onAction,
  onDismiss,
  testID,
}: ContextNudgeCardProps) {
  const styles = useThemedStyles(createHomeStyles);

  const content = (
    <View style={styles.contextNudgeContent} testID={testID}>
      <View style={[styles.contextNudgeIconCircle, { backgroundColor: iconColor + '20' }]}>
        <Feather name={icon} size={18} color={iconColor} />
      </View>
      <View style={styles.contextNudgeText}>
        <ThemedText variant="label" color={iconColor}>{title}</ThemedText>
        <ThemedText variant="caption" color={Colors.textSecondary}>{body}</ThemedText>
      </View>
      {onAction ? (
        <Feather name="arrow-right" size={18} color={iconColor} />
      ) : null}
      <Pressable
        onPress={onDismiss}
        hitSlop={8}
        testID={testID ? `${testID}-dismiss` : undefined}
        accessibilityRole="button"
        accessibilityLabel="Avfärda"
      >
        <Feather name="x" size={16} color={Colors.textMuted} />
      </Pressable>
    </View>
  );

  return (
    <Card style={styles.contextNudge}>
      {onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={title}>
          {content}
        </Pressable>
      ) : (
        content
      )}
    </Card>
  );
}
