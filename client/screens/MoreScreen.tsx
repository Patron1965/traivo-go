import React, { useState, useCallback, useMemo } from 'react';
import { View, ScrollView, Pressable, StyleSheet, Modal } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Colors, Spacing, BorderRadius, FontSize } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { useAuth } from '../context/AuthContext';
import { useUnreadCount } from '../hooks/useNotifications';
import { hapticLight, hapticSelection } from '../utils/haptics';
import { getUncompletedTodoCount } from './TodoScreen';

type FeatherName = ComponentProps<typeof Feather>['name'];

interface MoreItem {
  id: string;
  label: string;
  icon: FeatherName;
  screen?: string;
  color: string;
  bgColor: string;
  badge?: number;
  onPress?: () => void;
  destructive?: boolean;
  testID?: string;
}

interface MoreSection {
  id: string;
  title: string;
  items: MoreItem[];
}

export function MoreScreen() {
  const styles = useThemedStyles(createMoreStyles);
  const navigation = useNavigation<any>();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { user, isOnline, logout } = useAuth();
  const unreadCount = useUnreadCount();
  const [todoCount, setTodoCount] = useState(0);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getUncompletedTodoCount().then(setTodoCount);
    }, [])
  );

  const initials = useMemo(() => {
    if (!user?.name) return '?';
    const parts = user.name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return user.name.substring(0, 2).toUpperCase();
  }, [user?.name]);

  const navigateTo = (screen: string) => {
    hapticSelection();
    navigation.navigate(screen);
  };

  const sections: MoreSection[] = [
    {
      id: 'work',
      title: 'Mitt arbete',
      items: [
        {
          id: 'todo',
          label: 'Att göra',
          icon: 'list',
          screen: 'Todo',
          color: '#F97316',
          bgColor: '#FFEDD5',
          badge: todoCount > 0 ? todoCount : undefined,
          testID: 'button-more-todo',
        },
        {
          id: 'dayreport',
          label: 'Dagsrapport',
          icon: 'file-text',
          screen: 'DayReport',
          color: Colors.primary,
          bgColor: Colors.primaryLight + '30',
          testID: 'button-more-dayreport',
        },
        {
          id: 'deviations',
          label: 'Mina avvikelser',
          icon: 'alert-triangle',
          screen: 'MyDeviations',
          color: '#E67E22',
          bgColor: '#FFF3E0',
          testID: 'button-more-deviations',
        },
        {
          id: 'customerReports',
          label: 'Kundrapporter',
          icon: 'file-text',
          screen: 'CustomerReports',
          color: Colors.success,
          bgColor: '#E8F5E9',
          testID: 'button-more-customer-reports',
        },
      ],
    },
    {
      id: 'tools',
      title: 'Verktyg',
      items: [
        {
          id: 'ai',
          label: 'AI-Assistent',
          icon: 'cpu',
          screen: 'AIAssistant',
          color: '#7C3AED',
          bgColor: '#F0E6FF',
          testID: 'button-more-ai',
        },
        {
          id: 'statistics',
          label: 'Statistik',
          icon: 'bar-chart-2',
          screen: 'Statistics',
          color: Colors.primary,
          bgColor: Colors.primaryLight + '20',
          testID: 'button-more-statistics',
        },
        {
          id: 'notifications',
          label: 'Aviseringar',
          icon: 'bell',
          screen: 'Notifications',
          color: '#2196F3',
          bgColor: '#E3F2FD',
          badge: unreadCount > 0 ? unreadCount : undefined,
          testID: 'button-more-notifications',
        },
      ],
    },
    {
      id: 'account',
      title: 'Konto',
      items: [
        {
          id: 'profile',
          label: 'Min profil',
          icon: 'user',
          screen: 'Profile',
          color: Colors.info,
          bgColor: Colors.infoLight,
          testID: 'button-more-profile',
        },
        {
          id: 'settings',
          label: 'Inställningar',
          icon: 'settings',
          screen: 'Settings',
          color: '#7B1FA2',
          bgColor: '#F3E5F5',
          testID: 'button-more-settings',
        },
        {
          id: 'logout',
          label: 'Logga ut',
          icon: 'log-out',
          color: Colors.danger,
          bgColor: '#FFEBEE',
          destructive: true,
          onPress: () => {
            hapticLight();
            setShowLogoutConfirm(true);
          },
          testID: 'button-more-logout',
        },
      ],
    },
  ];

  return (
    <View style={styles.container} testID="screen-More">
      <ScrollView
        contentContainerStyle={{
          paddingTop: headerHeight + Spacing.md,
          paddingBottom: tabBarHeight + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
      >
        <Card style={styles.userCard}>
          <View style={styles.avatar}>
            <ThemedText variant="heading" color="#fff" style={styles.initialsText}>
              {initials}
            </ThemedText>
          </View>
          <View style={styles.userInfo}>
            <ThemedText variant="subheading" numberOfLines={1}>
              {user?.name || 'Tekniker'}
            </ThemedText>
            <View style={styles.userMetaRow}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: isOnline ? '#16A34A' : '#DC2626' },
                ]}
              />
              <ThemedText variant="caption" color={Colors.textSecondary}>
                {isOnline ? 'Online' : 'Offline'}
                {user?.role ? ` · ${user.role === 'driver' ? 'Tekniker' : user.role}` : ''}
              </ThemedText>
            </View>
          </View>
        </Card>

        {sections.map((section) => (
          <View key={section.id} style={styles.section}>
            <ThemedText
              variant="caption"
              color={Colors.textMuted}
              style={styles.sectionTitle}
            >
              {section.title.toUpperCase()}
            </ThemedText>
            <Card style={styles.sectionCard}>
              {section.items.map((item, idx) => (
                <Pressable
                  key={item.id}
                  style={[styles.row, idx > 0 ? styles.rowBorder : null]}
                  onPress={() => {
                    if (item.onPress) {
                      item.onPress();
                    } else if (item.screen) {
                      navigateTo(item.screen);
                    }
                  }}
                  testID={item.testID}
                >
                  <View style={[styles.iconWrap, { backgroundColor: item.bgColor }]}>
                    <Feather name={item.icon} size={18} color={item.color} />
                  </View>
                  <ThemedText
                    variant="body"
                    color={item.destructive ? Colors.danger : Colors.text}
                    style={styles.label}
                  >
                    {item.label}
                  </ThemedText>
                  {item.badge && item.badge > 0 ? (
                    <View style={styles.badge}>
                      <ThemedText variant="caption" color="#fff" style={styles.badgeText}>
                        {item.badge > 99 ? '99+' : item.badge}
                      </ThemedText>
                    </View>
                  ) : !item.destructive ? (
                    <Feather name="chevron-right" size={18} color={Colors.textMuted} />
                  ) : null}
                </Pressable>
              ))}
            </Card>
          </View>
        ))}

        <ThemedText variant="caption" color={Colors.textMuted} style={styles.versionText}>
          Traivo Go v2.0
        </ThemedText>
      </ScrollView>

      <Modal
        visible={showLogoutConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutConfirm(false)}
      >
        <Pressable style={styles.confirmOverlay} onPress={() => setShowLogoutConfirm(false)}>
          <View style={styles.confirmContent}>
            <View style={styles.confirmIcon}>
              <Feather name="log-out" size={24} color={Colors.danger} />
            </View>
            <ThemedText variant="subheading" style={styles.confirmTitle}>
              Logga ut?
            </ThemedText>
            <ThemedText
              variant="body"
              color={Colors.textSecondary}
              style={styles.confirmDesc}
            >
              Du kommer att behöva logga in igen för att använda appen.
            </ThemedText>
            <View style={styles.confirmButtons}>
              <Pressable
                style={styles.confirmCancelBtn}
                onPress={() => setShowLogoutConfirm(false)}
                testID="button-cancel-logout"
              >
                <ThemedText variant="body" color={Colors.textSecondary}>
                  Avbryt
                </ThemedText>
              </Pressable>
              <Pressable
                style={styles.confirmLogoutBtn}
                onPress={() => {
                  setShowLogoutConfirm(false);
                  logout();
                }}
                testID="button-confirm-logout"
              >
                <ThemedText variant="body" color={Colors.textInverse}>
                  Logga ut
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const createMoreStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
  },
  userInfo: {
    flex: 1,
  },
  userMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  sectionCard: {
    paddingVertical: 0,
    paddingHorizontal: 0,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    minHeight: 56,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    flex: 1,
  },
  badge: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
    lineHeight: 14,
  },
  versionText: {
    textAlign: 'center',
    marginTop: Spacing.md,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  confirmContent: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  confirmIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFEBEE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  confirmTitle: {
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  confirmDesc: {
    textAlign: 'center',
    marginBottom: Spacing.xl,
    lineHeight: 22,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: Spacing.md,
    width: '100%',
  },
  confirmCancelBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  confirmLogoutBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.danger,
  },
});
