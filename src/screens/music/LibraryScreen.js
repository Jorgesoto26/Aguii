// src/screens/music/LibraryScreen.js
// Pantalla de Tu Biblioteca Dark Glassmorphic (Fiel a DiseñoTuBiblioteca.png)

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  RefreshControl,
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
import { eventBus, EVENTS } from '../../utils/eventBus';

const TABS = ['Playlists', 'Artistas', 'Álbumes', 'Favoritos'];

export default function LibraryScreen({ navigation }) {
  const { library } = useAuth();
  const { playTrack } = usePlayer();
  const [activeTab, setActiveTab] = useState('Playlists');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [artists, setArtists] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [favoriteTracks, setFavoriteTracks] = useState([]);

  const loadTabData = useCallback(async () => {
    const libId = library?.id || library?.library_id;
    if (!libId) return;

    try {
      setLoading(true);
      // Siempre mantenemos actualizados los favoritos para la tarjeta principal
      const allTracks = await musicService.getTracks(libId);
      const favs = (allTracks || []).filter(t => t.is_favorite === 1);
      setFavoriteTracks(favs);

      if (activeTab === 'Artistas') {
        const data = await musicService.getArtists(libId);
        setArtists(data || []);
      } else if (activeTab === 'Álbumes') {
        const data = await musicService.getAlbums(libId);
        setAlbums(data || []);
      }
    } catch (err) {
      console.log(`Error cargando pestaña ${activeTab}:`, err);
    } finally {
      setLoading(false);
    }
  }, [library, activeTab]);

  useEffect(() => {
    loadTabData();

    const unsubSync = eventBus.on(EVENTS.SYNC_COMPLETED, () => {
      loadTabData();
    });

    return unsubSync;
  }, [loadTabData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadTabData();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <View style={styles.container}>
        {/* Encabezado con Avatar Agüií y botón de Ajustes */}
        <View style={styles.header}>
          <Text style={styles.title}>Tu biblioteca</Text>
          <View style={styles.headerActions}>
            <HeaderBrandAvatar />
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => navigation.navigate('Ajustes')}
              activeOpacity={0.8}
            >
              <Text style={styles.gearIcon}>⚙</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Pestañas Horizontales Translúcidas */}
        <View style={styles.tabsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsScroll}
          >
            {TABS.map(tab => {
              const isActive = activeTab === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  style={[styles.tabPill, isActive && styles.tabPillActive]}
                  onPress={() => setActiveTab(tab)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                    {tab}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={COLORS.brandCoral}
              colors={[COLORS.brandCoral]}
            />
          }
        >
          {/* Pestaña: PLAYLISTS */}
          {activeTab === 'Playlists' && (
            <>
              {/* Tarjeta 1: Tus me gusta */}
              <GlassCard
                style={styles.favoriteCard}
                onPress={() => setActiveTab('Favoritos')}
              >
                <View style={styles.favoriteRow}>
                  <View style={styles.heartIconBox}>
                    <Text style={styles.heartIcon}>♥</Text>
                  </View>
                  <View style={styles.favoriteDetails}>
                    <Text style={styles.favoriteTitle}>Tus me gusta</Text>
                    <Text style={styles.favoriteCount}>
                      {favoriteTracks.length} canciones
                    </Text>
                  </View>
                </View>
              </GlassCard>

              {/* Tarjeta 2: Tus listas personalizadas (vacío fiel al mockup) */}
              <GlassCard style={styles.playlistCard}>
                <View style={styles.playlistEmptyContainer}>
                  <View style={styles.folderIconBox}>
                    <Text style={styles.folderIcon}>📁</Text>
                  </View>
                  <Text style={styles.playlistEmptyTitle}>Tus listas personalizadas</Text>
                  <Text style={styles.playlistEmptySubtitle}>
                    Podrás agrupar tus canciones y crear listas de reproducción personalizadas.
                  </Text>
                </View>
              </GlassCard>
            </>
          )}

          {/* Pestaña: ARTISTAS */}
          {activeTab === 'Artistas' &&
            (loading ? (
              <SkeletonTrackList count={4} />
            ) : artists.length > 0 ? (
              <View style={styles.list}>
                {artists.map((artist, idx) => (
                  <GlassCard
                    key={artist.id || `art-${idx}`}
                    style={styles.cardItem}
                    onPress={() => navigation.navigate('ArtistDetail', { artist })}
                  >
                    <View style={styles.itemRow}>
                      <View style={styles.artistAvatar}>
                        <Text style={styles.artistAvatarText}>
                          {(artist.name || 'A').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.itemDetails}>
                        <Text style={styles.itemTitle}>{artist.name}</Text>
                        <Text style={styles.itemSubtitle}>Artista</Text>
                      </View>
                    </View>
                  </GlassCard>
                ))}
              </View>
            ) : (
              <GlassCard style={styles.emptyCard}>
                <View style={styles.emptyContent}>
                  <Text style={styles.emptyIcon}>🎤</Text>
                  <Text style={styles.emptyTitle}>Sin artistas catalogados</Text>
                  <Text style={styles.emptySubtitle}>
                    Sincroniza tu Google Drive para descubrir a los artistas de tu colección.
                  </Text>
                  <TouchableOpacity
                    style={styles.emptyButton}
                    onPress={() => navigation.navigate('DriveSync')}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.emptyButtonText}>Sincronizar Drive</Text>
                  </TouchableOpacity>
                </View>
              </GlassCard>
            ))}

          {/* Pestaña: ÁLBUMES */}
          {activeTab === 'Álbumes' &&
            (loading ? (
              <SkeletonTrackList count={4} />
            ) : albums.length > 0 ? (
              <View style={styles.list}>
                {albums.map((album, idx) => (
                  <GlassCard
                    key={album.id || `alb-${idx}`}
                    style={styles.cardItem}
                    onPress={() => navigation.navigate('AlbumDetail', { album })}
                  >
                    <View style={styles.itemRow}>
                      {album.cover_path ? (
                        <Image source={{ uri: album.cover_path }} style={styles.albumCover} />
                      ) : (
                        <View style={styles.albumCoverPlaceholder}>
                          <Text style={styles.albumCoverNote}>💿</Text>
                        </View>
                      )}
                      <View style={styles.itemDetails}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {album.title}
                        </Text>
                        <Text style={styles.itemSubtitle}>
                          {album.artist_name ? `${album.artist_name} • ` : ''}
                          {album.release_year || 'Álbum'}
                        </Text>
                      </View>
                    </View>
                  </GlassCard>
                ))}
              </View>
            ) : (
              <GlassCard style={styles.emptyCard}>
                <View style={styles.emptyContent}>
                  <Text style={styles.emptyIcon}>💿</Text>
                  <Text style={styles.emptyTitle}>Sin álbumes catalogados</Text>
                  <Text style={styles.emptySubtitle}>
                    Sincroniza tu Google Drive para organizar tus álbumes.
                  </Text>
                  <TouchableOpacity
                    style={styles.emptyButton}
                    onPress={() => navigation.navigate('DriveSync')}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.emptyButtonText}>Sincronizar Drive</Text>
                  </TouchableOpacity>
                </View>
              </GlassCard>
            ))}

          {/* Pestaña: FAVORITOS */}
          {activeTab === 'Favoritos' &&
            (loading ? (
              <SkeletonTrackList count={4} />
            ) : favoriteTracks.length > 0 ? (
              <View style={styles.list}>
                {favoriteTracks.map((track, idx) => (
                  <GlassCard
                    key={track.id || `fav-${idx}`}
                    style={styles.cardItem}
                    onPress={() => playTrack(track, favoriteTracks)}
                  >
                    <View style={styles.itemRow}>
                      <View style={styles.favIconBox}>
                        <Text style={styles.favHeartIcon}>♥</Text>
                      </View>
                      <View style={styles.itemDetails}>
                        <Text style={styles.itemTitle}>{track.title}</Text>
                        <Text style={styles.itemSubtitle}>{track.artist_name}</Text>
                      </View>
                    </View>
                  </GlassCard>
                ))}
              </View>
            ) : (
              <GlassCard style={styles.emptyCard}>
                <View style={styles.emptyContent}>
                  <Text style={styles.emptyIcon}>♥</Text>
                  <Text style={styles.emptyTitle}>No tienes canciones favoritas</Text>
                  <Text style={styles.emptySubtitle}>
                    Toca el corazón en cualquier canción para guardarla aquí.
                  </Text>
                </View>
              </GlassCard>
            ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  title: {
    fontSize: FONTS.sizes.hero,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: SPACING.sm,
  },
  gearIcon: {
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  tabsContainer: {
    paddingVertical: SPACING.sm,
  },
  tabsScroll: {
    paddingHorizontal: SPACING.lg,
  },
  tabPill: {
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.xs + 3,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    marginRight: SPACING.sm,
  },
  tabPillActive: {
    backgroundColor: COLORS.brandCoral,
    borderColor: COLORS.brandCoral,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '600',
  },
  tabTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl + 40,
    paddingTop: SPACING.xs,
  },
  favoriteCard: {
    marginVertical: SPACING.sm,
  },
  favoriteRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heartIconBox: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brandCoral,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  heartIcon: {
    color: '#FFFFFF',
    fontSize: 26,
  },
  favoriteDetails: {
    marginLeft: SPACING.md,
    flex: 1,
  },
  favoriteTitle: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
  },
  favoriteCount: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    marginTop: 4,
  },
  playlistCard: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  playlistEmptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: SPACING.lg,
  },
  folderIconBox: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 184, 0, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 184, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  folderIcon: {
    fontSize: 32,
  },
  playlistEmptyTitle: {
    fontSize: FONTS.sizes.md + 1,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  playlistEmptySubtitle: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 290,
  },
  list: {
    width: '100%',
    marginTop: SPACING.xs,
  },
  cardItem: {
    marginBottom: SPACING.xs + 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  artistAvatar: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandCoral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistAvatarText: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  albumCover: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
  },
  albumCoverPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumCoverNote: {
    fontSize: 20,
  },
  favIconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 94, 87, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favHeartIcon: {
    color: COLORS.brandCoral,
    fontSize: 20,
  },
  itemDetails: {
    marginLeft: SPACING.md,
    flex: 1,
  },
  itemTitle: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
  },
  itemSubtitle: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    marginTop: 2,
  },
  emptyCard: {
    marginTop: SPACING.md,
  },
  emptyContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: SPACING.lg,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.md,
    maxWidth: 280,
  },
  emptyButton: {
    backgroundColor: COLORS.brandCoral,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.full,
  },
  emptyButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
  },
});

