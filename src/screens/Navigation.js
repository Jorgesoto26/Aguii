// src/screens/Navigation.js
// Configuración de Navegación Principal y Bottom Tabs con MiniPlayer, NowPlaying y Píldora Coral Activa (Diseño Oficial Agüií)

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth, DEV_BYPASS_AUTH } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { RADIO_ONLY_MODE } from '../config/env';
import AppBackground from '../components/AppBackground';
import MiniPlayer from '../components/MiniPlayer';
import LoginScreen from './auth/LoginScreen';
import MusicHomeScreen from './music/MusicHomeScreen';
import ExploreScreen from './music/ExploreScreen';
import LibraryScreen from './music/LibraryScreen';
import AlbumDetailScreen from './music/AlbumDetailScreen';
import ArtistDetailScreen from './music/ArtistDetailScreen';
import NowPlayingScreen from './music/NowPlayingScreen';
import CinemaHomeScreen from './video/CinemaHomeScreen';
import MovieDetailScreen from './video/MovieDetailScreen';
import SeriesDetailScreen from './video/SeriesDetailScreen';
import VideoPlayerScreen from './video/VideoPlayerScreen';
import RadioHomeScreen from './radio/RadioHomeScreen';
import SettingsScreen from './settings/SettingsScreen';
import DriveSyncScreen from './settings/DriveSyncScreen';
import { COLORS, SPACING, RADIUS } from '../theme/aguiiTheme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const RootStack = createNativeStackNavigator();

const defaultStackOptions = {
  headerShown: false,
  cardStyle: { backgroundColor: 'transparent' },
};

const TAB_ICONS = {
  Inicio: '🏠',
  Cine: '🎬',
  Radio: '📻',
  Buscar: '🔍',
  'Tu Biblioteca': '📚',
  Ajustes: '⚙',
};

function HomeStack() {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="MusicHome" component={MusicHomeScreen} />
      <Stack.Screen name="DriveSync" component={DriveSyncScreen} />
      <Stack.Screen name="AlbumDetail" component={AlbumDetailScreen} />
      <Stack.Screen name="ArtistDetail" component={ArtistDetailScreen} />
      <Stack.Screen name="MovieDetail" component={MovieDetailScreen} />
      <Stack.Screen name="SeriesDetail" component={SeriesDetailScreen} />
    </Stack.Navigator>
  );
}

function CinemaStack() {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="CinemaHome" component={CinemaHomeScreen} />
      <Stack.Screen name="MovieDetail" component={MovieDetailScreen} />
      <Stack.Screen name="SeriesDetail" component={SeriesDetailScreen} />
      <Stack.Screen name="DriveSync" component={DriveSyncScreen} />
    </Stack.Navigator>
  );
}

function RadioStack() {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="RadioHome" component={RadioHomeScreen} />
    </Stack.Navigator>
  );
}

function ExploreStack() {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="ExploreHome" component={ExploreScreen} />
      <Stack.Screen name="AlbumDetail" component={AlbumDetailScreen} />
      <Stack.Screen name="ArtistDetail" component={ArtistDetailScreen} />
      <Stack.Screen name="MovieDetail" component={MovieDetailScreen} />
      <Stack.Screen name="SeriesDetail" component={SeriesDetailScreen} />
    </Stack.Navigator>
  );
}

function LibraryStack() {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="LibraryHome" component={LibraryScreen} />
      <Stack.Screen name="DriveSync" component={DriveSyncScreen} />
      <Stack.Screen name="AlbumDetail" component={AlbumDetailScreen} />
      <Stack.Screen name="ArtistDetail" component={ArtistDetailScreen} />
      <Stack.Screen name="MovieDetail" component={MovieDetailScreen} />
      <Stack.Screen name="SeriesDetail" component={SeriesDetailScreen} />
    </Stack.Navigator>
  );
}

function SettingsStack() {
  return (
    <Stack.Navigator screenOptions={defaultStackOptions}>
      <Stack.Screen name="SettingsHome" component={SettingsScreen} />
      <Stack.Screen name="DriveSync" component={DriveSyncScreen} />
    </Stack.Navigator>
  );
}

function CustomTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const { currentTrack } = usePlayer();
  const dynamicPadding = insets.bottom > 0 ? { paddingBottom: insets.bottom } : styles.defaultTabBarBottom;

  const activeTabName = state.routes[state.index]?.name;
  const isRadioPlaying = Boolean(
    currentTrack?.isLive ||
      currentTrack?.rawItem?.isRadio ||
      String(currentTrack?.id || '').startsWith('radio_')
  );
  const showMiniPlayer = !(activeTabName === 'Radio' && isRadioPlaying);

  const isCompactTabBar = state.routes.length <= 3;

  return (
    <View style={styles.tabBarWrapper}>
      {showMiniPlayer && <MiniPlayer />}
      <View
        style={[
          styles.tabBarContainer,
          isCompactTabBar && styles.tabBarContainerCompact,
          dynamicPadding,
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            options.tabBarLabel !== undefined
              ? options.tabBarLabel
              : options.title !== undefined
              ? options.title
              : route.name;

          const isFocused = state.index === index;
          const icon = TAB_ICONS[route.name] || '•';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          if (isFocused) {
            return (
              <TouchableOpacity
                key={route.key}
                accessibilityRole="button"
                accessibilityState={{ selected: true }}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                testID={options.tabBarTestID}
                onPress={onPress}
                style={[styles.activeTabPill, isCompactTabBar && styles.compactTabItem]}
                activeOpacity={0.85}
              >
                <Text style={styles.activeTabIcon}>{icon}</Text>
                <Text style={styles.activeTabLabel} numberOfLines={1}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          }

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: false }}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              onPress={onPress}
              style={[styles.inactiveTab, isCompactTabBar && styles.compactTabItem]}
              activeOpacity={0.7}
            >
              <Text style={styles.inactiveTabIcon}>{icon}</Text>
              <Text style={styles.inactiveTabLabel} numberOfLines={1}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const renderCustomTabBar = props => <CustomTabBar {...props} />;

function MainTabs() {
  if (RADIO_ONLY_MODE) {
    return (
      <Tab.Navigator
        initialRouteName="Radio"
        tabBar={renderCustomTabBar}
        sceneContainerStyle={styles.transparentScene}
        screenOptions={{
          headerShown: false,
        }}
      >
        <Tab.Screen name="Radio" component={RadioStack} />
        <Tab.Screen name="Ajustes" component={SettingsStack} />
      </Tab.Navigator>
    );
  }

  return (
    <Tab.Navigator
      tabBar={renderCustomTabBar}
      sceneContainerStyle={styles.transparentScene}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen name="Inicio" component={HomeStack} />
      <Tab.Screen name="Cine" component={CinemaStack} />
      <Tab.Screen name="Radio" component={RadioStack} />
      <Tab.Screen name="Buscar" component={ExploreStack} />
      <Tab.Screen
        name="Tu Biblioteca"
        component={LibraryStack}
        options={{ tabBarLabel: 'Biblioteca' }}
      />
      <Tab.Screen name="Ajustes" component={SettingsStack} />
    </Tab.Navigator>
  );
}

export default function Navigation() {
  const { session, loading } = useAuth();

  if (loading && !DEV_BYPASS_AUTH && !RADIO_ONLY_MODE) {
    return (
      <View style={styles.loadingContainer}>
        <AppBackground />
        <View style={styles.loadingBrand}>
          <Text style={styles.loadingLogo}>A</Text>
        </View>
        <ActivityIndicator
          size="large"
          color={COLORS.brandCoral}
          style={{ marginTop: SPACING.md }}
        />
      </View>
    );
  }

  const isAuthenticated = session || DEV_BYPASS_AUTH || RADIO_ONLY_MODE;

  return (
    <View style={styles.rootContainer}>
      <AppBackground />
      {isAuthenticated ? (
        <RootStack.Navigator
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        >
          <RootStack.Screen name="MainTabs" component={MainTabs} />
          <RootStack.Screen
            name="VideoPlayer"
            component={VideoPlayerScreen}
            options={{ animation: 'fade' }}
          />
        </RootStack.Navigator>
      ) : (
        <LoginScreen />
      )}
      <NowPlayingScreen />
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  loadingBrand: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.brandRed,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  loadingLogo: {
    fontSize: 36,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  tabBarWrapper: {
    backgroundColor: 'transparent',
  },
  tabBarContainer: {
    backgroundColor: COLORS.playerBar,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  tabBarContainerCompact: {
    justifyContent: 'space-evenly',
  },
  compactTabItem: {
    maxWidth: 130,
  },
  defaultTabBarBottom: {
    paddingBottom: 6,
  },
  transparentScene: {
    backgroundColor: 'transparent',
  },
  activeTabPill: {
    backgroundColor: COLORS.brandCoral,
    borderRadius: 14,
    flex: 1,
    maxWidth: 58,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 1,
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 4,
  },
  activeTabIcon: {
    fontSize: 16,
    color: '#FFFFFF',
  },
  activeTabLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 1,
  },
  inactiveTab: {
    flex: 1,
    maxWidth: 58,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 1,
  },
  inactiveTabIcon: {
    fontSize: 16,
    color: COLORS.textMuted,
  },
  inactiveTabLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 1,
  },
});
