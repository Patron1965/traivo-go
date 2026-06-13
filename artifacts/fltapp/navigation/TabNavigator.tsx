import React, { useState, useCallback } from 'react';
import { StyleSheet, View, Platform, Image, Pressable } from 'react-native';
import { createBottomTabNavigator, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { HomeScreen } from '../screens/HomeScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { MapScreen } from '../screens/MapScreen';
import { TeamScreen } from '../screens/TeamScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { getUncompletedTodoCount } from '../screens/TodoScreen';
import { ScreenErrorBoundary } from '../components/ScreenErrorBoundary';
import { HeaderRightButtons } from '../components/HeaderRightButtons';
import { useScreenOptions } from '../hooks/useScreenOptions';
import { useBranding, useThemeColors, useThemedStyles } from '../context/BrandingContext';
import { Colors, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { hapticLight } from '../utils/haptics';

const Tab = createBottomTabNavigator();

const FALLBACK_LOGO = require('../assets/traivo-logo.png');

function HeaderTitle() {
  const { branding } = useBranding();
  return (
    <Image
      source={branding.logoUrl ? { uri: branding.logoUrl } : FALLBACK_LOGO}
      style={{ width: 160, height: 44 }}
      resizeMode="contain"
      defaultSource={FALLBACK_LOGO}
    />
  );
}

function TabIcon({ name, color, focused }: { name: string; color: string; focused: boolean }) {
  const styles = useThemedStyles(createTabStyles);
  return (
    <View style={styles.tabIconWrap}>
      <Feather name={name as any} size={24} color={color} />
      {focused ? <View style={styles.tabIconDot} /> : null}
    </View>
  );
}

export function TabNavigator() {
  const styles = useThemedStyles(createTabStyles);
  const screenOptions = useScreenOptions();
  const themeColors = useThemeColors();
  const [moreBadge, setMoreBadge] = useState<number>(0);

  useFocusEffect(
    useCallback(() => {
      getUncompletedTodoCount().then(setMoreBadge);
      const interval = setInterval(() => getUncompletedTodoCount().then(setMoreBadge), 5000);
      return () => clearInterval(interval);
    }, [])
  );

  return (
    <Tab.Navigator
      screenOptions={{
        ...(screenOptions as unknown as BottomTabNavigationOptions),
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: themeColors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarItemStyle: styles.tabBarItem,
        headerRight: () => <HeaderRightButtons />,
        headerRightContainerStyle: { paddingRight: Spacing.md },
        tabBarButton: ({ ref, ...props }) => (
          <Pressable
            {...props}
            onPress={(e) => {
              hapticLight();
              props.onPress?.(e);
            }}
          />
        ),
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{
          headerTitle: () => <HeaderTitle />,
          tabBarLabel: 'Hem',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="home" color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="OrdersTab"
        component={OrdersScreen}
        options={{
          headerTitle: 'Uppdrag',
          tabBarLabel: 'Uppdrag',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="clipboard" color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="MapTab"
        options={{
          headerTitle: 'Karta',
          tabBarLabel: 'Karta',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="map" color={color} focused={focused} />
          ),
        }}
      >
        {(props: any) => (
          <ScreenErrorBoundary fallbackTitle="Kartan kunde inte visas" fallbackIcon="map">
            <MapScreen {...props} />
          </ScreenErrorBoundary>
        )}
      </Tab.Screen>
      <Tab.Screen
        name="TeamTab"
        component={TeamScreen}
        options={{
          headerTitle: 'Mitt team',
          tabBarLabel: 'Team',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="users" color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="MoreTab"
        component={MoreScreen}
        options={{
          headerTitle: 'Mer',
          tabBarLabel: 'Mer',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="more-horizontal" color={color} focused={focused} />
          ),
          tabBarBadge: moreBadge > 0 ? moreBadge : undefined,
          tabBarBadgeStyle: styles.moreBadge,
        }}
      />
    </Tab.Navigator>
  );
}

// Themed style factory: re-evaluated by useThemedStyles whenever the
// tenant's brand colors change so the tab bar/icon backgrounds reflect
// the active tenant without remount.
const createTabStyles = () => StyleSheet.create({
  tabBar: {
    backgroundColor: Colors.surface,
    borderTopColor: Colors.border,
    borderTopWidth: 1,
    height: Platform.OS === 'ios' ? 96 : 76,
    paddingBottom: Platform.OS === 'ios' ? 28 : 10,
    paddingTop: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  tabBarItem: {
    paddingTop: 4,
    gap: 2,
  },
  tabBarLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: FontSize.md,
    marginTop: 2,
  },
  tabIconWrap: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIconDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  moreBadge: {
    backgroundColor: '#F97316',
    fontSize: 12,
    fontWeight: '700',
    minWidth: 18,
    height: 18,
    lineHeight: 14,
  },
});
