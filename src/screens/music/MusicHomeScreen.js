// src/screens/music/MusicHomeScreen.js
// Pantalla de Inicio Musical (Diseño Oficial Agüií - Dark Glassmorphism)

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import HeaderBrandAvatar from '../../components/HeaderBrandAvatar';
import { SkeletonTrackList } from '../../components/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { musicService } from '../../services/musicService';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';
import { SyncWithSupabase } from '../../utils/sync';
import { eventBus, EVENTS } from '../../utils/eventBus';

export default function MusicHomeScreen({ navigation }) {
  const { user, profile, library } = useAuth();
  const { playTrack, currentTrack, isPlaying } = usePlayer();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tracks, setTracks] = useState([]);

  const greeting = getGreeting();

  const loadData = useCallback(async () => {
    const libId = library?.id || library?.library_id;
    if (!libId) return;
    try {
      setLoading(true);
      const items = await musicService.getTracks(libId);
      setTracks(items || []);
    } catch (err) {
      console.log('Error cargando pistas:', err);
    } finally {
      setLoading(false);
    }
  }, [library]);

  useEffect(() => {
    loadData();

    const unsubSync = eventBus.on(EVENTS.SYNC_COMPLETED, () => {
      loadData();
    });

    return unsubSync;
  }, [loadData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await SyncWithSupabase();
    await loadData();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.brandCoral}
            colors={[COLORS.brandCoral]}
          />
        }
      >
        {/* Encabezado Principal según DiseñoInicio.png */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.userName}>
              {profile?.display_name || user?.email?.split('@')[0] || 'desarrollo'}
            </Text>
          </View>

          <View style={styles.headerRightActions}>
            <HeaderBrandAvatar size={42} />
            <TouchableOpacity
              style={styles.settingsCircleButton}
              onPress={() => navigation.navigate('Ajustes')}
              activeOpacity={0.7}
            >
              <Text style={styles.settingsCircleIcon}>⚙</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tarjeta de Biblioteca Conectada */}
        <GlassCard style={styles.libraryCard}>
          <View style={styles.libraryRow}>
            <View style={styles.libraryInfo}>
              <Text style={styles.libraryLabel}>BIBLIOTECA CONECTADA</Text>
              <Text style={styles.libraryName}>
                {library?.name || 'Mi Biblioteca Multimedia'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.syncButtonPill}
              onPress={() => navigation.navigate('DriveSync')}
              activeOpacity={0.85}
            >
              <Text style={styles.syncButtonText}>🔄 Sincronizar</Text>
            </TouchableOpacity>
          </View>
        </GlassCard>

        {/* Título de Sección: Continuar escuchando */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Continuar escuchando</Text>
        </View>

        {loading ? (
          <SkeletonTrackList count={4} />
        ) : tracks.length > 0 ? (
          <View style={styles.tracksList}>
            {tracks.map((item, index) => {
              const isCurrentPlaying =
                (currentTrack?.id || currentTrack?.title) === (item.id || item.title);

              return (
                <GlassCard
                  key={item.id || `track-${index}`}
                  style={styles.trackCard}
                  onPress={() => playTrack(item, tracks)}
                >
                  <View style={styles.trackRow}>
                    {item.cover_path ? (
                      <Image source={{ uri: item.cover_path }} style={styles.trackCover} />
                    ) : (
                      <View style={styles.trackCoverPlaceholder}>
                        <Text style={styles.trackCoverNote}>🎵</Text>
                      </View>
                    )}
                    <View style={styles.trackMeta}>
                      <Text
                        style={[styles.trackTitle, isCurrentPlaying && styles.trackTitlePlaying]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text style={styles.trackSubtitle} numberOfLines={1}>
                        {item.artist_name} • {item.album_title}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.playButton}
                      onPress={() => playTrack(item, tracks)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.playIcon, isCurrentPlaying && styles.playIconPlaying]}>
                        {isCurrentPlaying && isPlaying ? '⏸' : '▶'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </GlassCard>
              );
            })}
          </View>
        ) : (
          /* Tarjeta de Estado Vacío idéntica a DiseñoInicio.png */
          <GlassCard style={styles.emptyCard}>
            <View style={styles.emptyIconContainer}>
              <Text style={styles.emptyMusicNote}>🎵</Text>
            </View>
            <Text style={styles.emptyTitle}>Tu biblioteca musical está vacía</Text>
            <Text style={styles.emptySubtitle}>
              Conecta tu carpeta de Google Drive en Ajustes para comenzar a escanear tu música.
            </Text>
            <TouchableOpacity
              style={styles.connectDriveButton}
              onPress={() => navigation.navigate('DriveSync')}
              activeOpacity={0.85}
            >
              <Text style={styles.driveIconTriangle}>▲</Text>
              <Text style={styles.connectDriveButtonText}>Conectar Google Drive</Text>
            </TouchableOpacity>
          </GlassCard>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xxl + 80,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    marginTop: SPACING.xs,
  },
  greeting: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  userName: {
    fontSize: FONTS.sizes.xxl,
    fontWeight: '900',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
  },
  settingsCircleButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsCircleIcon: {
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  libraryCard: {
    marginVertical: SPACING.md,
  },
  libraryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  libraryInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  libraryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  libraryName: {
    fontSize: FONTS.sizes.md,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  syncButtonPill: {
    backgroundColor: COLORS.brandCoral,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 3,
    borderRadius: RADIUS.full,
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontSize: FONTS.sizes.xs + 1,
    fontWeight: '700',
  },
  sectionHeader: {
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.lg + 2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  tracksList: {
    gap: SPACING.xs + 2,
  },
  trackCard: {
    marginBottom: SPACING.xs,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackCover: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  trackCoverPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackCoverNote: {
    fontSize: 22,
  },
  trackMeta: {
    flex: 1,
    marginLeft: SPACING.md,
    marginRight: SPACING.sm,
  },
  trackTitle: {
    fontSize: FONTS.sizes.sm + 1,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  trackTitlePlaying: {
    color: COLORS.brandCoral,
  },
  trackSubtitle: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: {
    fontSize: 14,
    color: COLORS.textPrimary,
    marginLeft: 2,
  },
  playIconPlaying: {
    color: COLORS.brandCoral,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl + 8,
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.xs,
  },
  emptyIconContainer: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  emptyMusicNote: {
    fontSize: 38,
    color: '#00E5FF',
  },
  emptyTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  emptySubtitle: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.xl,
  },
  connectDriveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandCoral,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.full,
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
  },
  driveIconTriangle: {
    color: '#FFD700',
    fontSize: 14,
    marginRight: 8,
    transform: [{ rotate: '30deg' }],
  },
  connectDriveButtonText: {
    color: '#FFFFFF',
    fontSize: FONTS.sizes.sm + 1,
    fontWeight: '700',
  },
});
