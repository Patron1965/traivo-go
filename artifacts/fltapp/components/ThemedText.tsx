import React from 'react';
import {
  Text,
  TextStyle,
  StyleSheet,
  StyleProp,
  GestureResponderEvent,
  AccessibilityRole,
} from 'react-native';
import { Colors, FontSize } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';

interface ThemedTextProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  variant?: 'title' | 'heading' | 'subheading' | 'body' | 'caption' | 'label';
  color?: string;
  numberOfLines?: number;
  testID?: string;
  onPress?: (event: GestureResponderEvent) => void;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
}

export function ThemedText({
  children,
  style,
  variant = 'body',
  color,
  numberOfLines,
  testID,
  onPress,
  accessibilityRole,
  accessibilityLabel,
}: ThemedTextProps) {
  // Read styles through useThemedStyles so the component re-renders (and the
  // factory re-evaluates the FontSize/Colors getters) whenever the user changes
  // text size, high contrast, or the theme.
  const styles = useThemedStyles(createStyles);
  return (
    <Text
      style={[styles[variant], color ? { color } : null, style]}
      numberOfLines={numberOfLines}
      testID={testID}
      onPress={onPress}
      accessibilityRole={accessibilityRole ?? (onPress ? 'button' : undefined)}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Text>
  );
}

const createStyles = () =>
  StyleSheet.create({
    title: {
      fontSize: FontSize.title,
      fontFamily: 'Inter_700Bold',
      color: Colors.text,
      letterSpacing: -0.5,
    },
    heading: {
      fontSize: FontSize.xxl,
      fontFamily: 'Inter_700Bold',
      color: Colors.text,
    },
    subheading: {
      fontSize: FontSize.xl,
      fontFamily: 'Inter_600SemiBold',
      color: Colors.text,
    },
    body: {
      fontSize: FontSize.md,
      fontFamily: 'Inter_400Regular',
      color: Colors.text,
      lineHeight: Math.round(FontSize.md * 1.25),
    },
    caption: {
      fontSize: FontSize.sm,
      fontFamily: 'Inter_400Regular',
      color: Colors.textSecondary,
    },
    label: {
      fontSize: FontSize.sm,
      fontFamily: 'Inter_600SemiBold',
      color: Colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
  });
