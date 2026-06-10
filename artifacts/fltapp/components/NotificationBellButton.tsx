import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from './ThemedText';
import { Colors } from '../constants/theme';
import { useUnreadCount } from '../hooks/useNotifications';
import { hapticLight } from '../utils/haptics';

type BellNav = NavigationProp<{ Notifications: undefined }>;

export function NotificationBellButton() {
  const navigation = useNavigation<BellNav>();
  const unreadCount = useUnreadCount();

  return (
    <Pressable
      onPress={() => {
        hapticLight();
        navigation.navigate('Notifications');
      }}
      style={styles.button}
      hitSlop={8}
      testID="button-notifications"
    >
      <Feather name="bell" size={22} color={Colors.text} />
      {unreadCount > 0 ? (
        <View style={styles.badge}>
          <ThemedText
            variant="caption"
            color={Colors.textInverse}
            style={styles.badgeText}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'relative',
    padding: 4,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: Colors.danger,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: Colors.surface,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    lineHeight: 14,
  },
});
