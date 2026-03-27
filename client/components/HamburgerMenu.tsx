import React, { useState, useCallback } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  Modal,
  ScrollView,
  Platform,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { ThemedText } from './ThemedText';
import { Colors, Spacing, FontSize, BorderRadius } from '../constants/theme';
import type { ComponentProps } from 'react';

type FeatherIconName = ComponentProps<typeof Feather>['name'];

interface MenuItem {
  id: string;
  label: string;
  icon: FeatherIconName;
  screen?: string;
  action?: () => void;
  color?: string;
  bgColor?: string;
  separator?: boolean;
  badge?: number;
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
}

export function HamburgerMenuButton() {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setVisible(true)}
        hitSlop={12}
        style={styles.menuButton}
        testID="button-hamburger-menu"
      >
        <Feather name="menu" size={24} color={Colors.text} />
      </Pressable>
      <HamburgerMenuModal visible={visible} onClose={() => setVisible(false)} />
    </>
  );
}

function HamburgerMenuModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { user, logout, isOnline, setIsOnline } = useAuth();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const navigateTo = useCallback(
    (screen: string) => {
      onClose();
      setTimeout(() => {
        navigation.navigate(screen);
      }, 150);
    },
    [navigation, onClose],
  );

  const menuItems: MenuItem[] = [
    {
      id: 'ai',
      label: 'AI-Assistent',
      icon: 'cpu',
      screen: 'AIAssistant',
      color: Colors.primary,
      bgColor: Colors.infoLight,
    },
    {
      id: 'notifications',
      label: 'Aviseringar',
      icon: 'bell',
      screen: 'Notifications',
      color: '#2196F3',
      bgColor: '#E3F2FD',
    },
    {
      id: 'team',
      label: 'Mitt team',
      icon: 'users',
      screen: 'Team',
      color: Colors.secondary,
      bgColor: Colors.successLight,
    },
    { id: 'sep1', label: '', icon: 'minus', separator: true },
    {
      id: 'statistics',
      label: 'Statistik',
      icon: 'bar-chart-2',
      screen: 'Statistics',
      color: Colors.primary,
      bgColor: Colors.primaryLight + '20',
    },
    {
      id: 'customer-reports',
      label: 'Kundrapporter',
      icon: 'file-text',
      screen: 'CustomerReports',
      color: Colors.success,
      bgColor: '#E8F5E9',
    },
    {
      id: 'my-deviations',
      label: 'Mina avvikelser',
      icon: 'alert-triangle',
      screen: 'MyDeviations',
      color: '#E67E22',
      bgColor: '#FFF3E0',
    },
    {
      id: 'route-feedback',
      label: 'Ruttbetyg',
      icon: 'star',
      screen: 'RouteFeedback',
      color: Colors.warning,
      bgColor: '#FFF8E1',
    },
    { id: 'sep2', label: '', icon: 'minus', separator: true },
    {
      id: 'settings',
      label: 'Inställningar',
      icon: 'settings',
      screen: 'Settings',
      color: '#7B1FA2',
      bgColor: '#F3E5F5',
    },
    {
      id: 'about',
      label: 'Om Traivo Go',
      icon: 'info',
      screen: 'Settings',
      color: Colors.info,
      bgColor: Colors.infoLight,
    },
  ];

  const handleLogout = () => {
    setShowLogoutConfirm(false);
    onClose();
    logout();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.menuPanel,
            { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.md },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* User header */}
          <View style={styles.userHeader}>
            <View style={styles.avatar}>
              <ThemedText variant="body" color="#fff" style={styles.initialsText}>
                {getInitials(user?.name)}
              </ThemedText>
            </View>
            <View style={styles.userInfo}>
              <ThemedText variant="label" numberOfLines={1}>
                {user?.name || 'Chaufför'}
              </ThemedText>
              <ThemedText variant="caption" color={Colors.textSecondary} numberOfLines={1}>
                {user?.role === 'driver' ? 'Chaufför' : user?.role}
              </ThemedText>
            </View>
            <Pressable
              style={[
                styles.onlineBadge,
                isOnline ? styles.onlineBadgeActive : styles.onlineBadgeInactive,
              ]}
              onPress={() => setIsOnline(!isOnline)}
              hitSlop={8}
            >
              <View
                style={[styles.onlineDot, isOnline ? styles.dotOnline : styles.dotOffline]}
              />
              <ThemedText
                variant="caption"
                color={isOnline ? '#16A34A' : '#DC2626'}
                style={styles.onlineLabel}
              >
                {isOnline ? 'Online' : 'Offline'}
              </ThemedText>
            </Pressable>
          </View>

          <View style={styles.headerDivider} />

          {/* Menu items */}
          <ScrollView
            style={styles.menuScroll}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {menuItems.map((item) => {
              if (item.separator) {
                return <View key={item.id} style={styles.separator} />;
              }
              return (
                <Pressable
                  key={item.id}
                  style={({ pressed }) => [
                    styles.menuItem,
                    pressed && styles.menuItemPressed,
                  ]}
                  onPress={() => {
                    if (item.action) {
                      item.action();
                    } else if (item.screen) {
                      navigateTo(item.screen);
                    }
                  }}
                  testID={`menu-item-${item.id}`}
                >
                  <View style={[styles.menuIcon, { backgroundColor: item.bgColor || Colors.infoLight }]}>
                    <Feather name={item.icon} size={18} color={item.color || Colors.text} />
                  </View>
                  <ThemedText variant="body" style={styles.menuLabel}>
                    {item.label}
                  </ThemedText>
                  <Feather name="chevron-right" size={16} color={Colors.textMuted} />
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.footerDivider} />

          {/* Logout button */}
          <Pressable
            style={({ pressed }) => [styles.logoutButton, pressed && styles.menuItemPressed]}
            onPress={() => setShowLogoutConfirm(true)}
            testID="menu-item-logout"
          >
            <View style={[styles.menuIcon, { backgroundColor: '#FFEBEE' }]}>
              <Feather name="log-out" size={18} color={Colors.danger} />
            </View>
            <ThemedText variant="body" color={Colors.danger} style={styles.menuLabel}>
              Logga ut
            </ThemedText>
          </Pressable>

          {/* Close button */}
          <Pressable style={styles.closeButton} onPress={onClose} hitSlop={12}>
            <Feather name="x" size={24} color={Colors.textMuted} />
          </Pressable>
        </Pressable>
      </Pressable>

      {/* Logout confirmation */}
      <Modal
        visible={showLogoutConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutConfirm(false)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <ThemedText variant="heading" style={styles.confirmTitle}>
              Logga ut?
            </ThemedText>
            <ThemedText variant="body" color={Colors.textSecondary} style={styles.confirmText}>
              Är du säker på att du vill logga ut?
            </ThemedText>
            <View style={styles.confirmButtons}>
              <Pressable
                style={[styles.confirmBtn, styles.confirmBtnCancel]}
                onPress={() => setShowLogoutConfirm(false)}
              >
                <ThemedText variant="label" color={Colors.textSecondary}>
                  Avbryt
                </ThemedText>
              </Pressable>
              <Pressable
                style={[styles.confirmBtn, styles.confirmBtnLogout]}
                onPress={handleLogout}
              >
                <ThemedText variant="label" color="#fff">
                  Logga ut
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const PANEL_WIDTH = Math.min(Dimensions.get('window').width * 0.82, 340);

const styles = StyleSheet.create({
  menuButton: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    flexDirection: 'row',
  },
  menuPanel: {
    width: PANEL_WIDTH,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 4, height: 0 },
        shadowOpacity: 0.2,
        shadowRadius: 16,
      },
      android: { elevation: 16 },
      default: {},
    }),
  },
  closeButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 56 : 16,
    right: 16,
    padding: 4,
  },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingRight: 36,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontSize: FontSize.md,
    fontFamily: 'Inter_700Bold',
  },
  userInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.round,
    gap: 4,
  },
  onlineBadgeActive: {
    backgroundColor: '#E8F5E9',
  },
  onlineBadgeInactive: {
    backgroundColor: '#FFEBEE',
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotOnline: {
    backgroundColor: '#16A34A',
  },
  dotOffline: {
    backgroundColor: '#DC2626',
  },
  onlineLabel: {
    fontSize: FontSize.xs,
    fontFamily: 'Inter_600SemiBold',
  },
  headerDivider: {
    height: 1,
    backgroundColor: Colors.divider,
    marginVertical: Spacing.sm,
  },
  menuScroll: {
    flex: 1,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.md,
  },
  menuItemPressed: {
    backgroundColor: Colors.background,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.divider,
    marginVertical: Spacing.xs,
    marginHorizontal: Spacing.xs,
  },
  footerDivider: {
    height: 1,
    backgroundColor: Colors.divider,
    marginVertical: Spacing.sm,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.md,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  confirmCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    width: '100%',
    maxWidth: 320,
  },
  confirmTitle: {
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  confirmText: {
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  confirmBtnCancel: {
    backgroundColor: Colors.background,
  },
  confirmBtnLogout: {
    backgroundColor: Colors.danger,
  },
});
