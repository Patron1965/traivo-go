import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { useThemePreference, useIsDark } from '../context/BrandingContext';
import { hapticLight } from '../utils/haptics';

export function ThemeToggleButton() {
  const isDark = useIsDark();
  const [, setThemePreference] = useThemePreference();

  return (
    <Pressable
      onPress={() => {
        hapticLight();
        setThemePreference(isDark ? 'light' : 'dark');
      }}
      style={styles.button}
      hitSlop={8}
      testID="button-theme-toggle"
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Byt till ljust läge' : 'Byt till mörkt läge'}
    >
      <Feather name={isDark ? 'sun' : 'moon'} size={22} color={Colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: 4,
  },
});
