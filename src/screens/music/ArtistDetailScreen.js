// src/screens/music/ArtistDetailScreen.js
// Pantalla de detalle de Artista con discografía y canciones principales (Zenda Blueprint)

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePlayer } from '../../context/PlayerContext';
import { useAuth } from '../../context/AuthContext';
import { musicService } from '../../services/musicService';
import AppBackground from '../../components/AppBackground';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme/aguiiTheme';

export default function ArtistDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { artist } = route.params || {};
  const { library } = useAuth();
  const { playTrack, currentTrack, isPlaying } = usePlayer();

  const [albums, setAlbums] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchArtistData = async () => {
      if (!artist?.id) {
        setLoading(false);
        return;
      }
      try {
        const [albumList, allTracks] = await Promise.all([
          musicService.getAlbums(library?.id),
          musicService.getTracks(library?.id),
        ]);

        if (isMounted) {
          const artistAlbums = (albumList || []).filter(
            a => a.artist_id === artist.id || a.artist_name === artist.name
          );
          const artistTracks = (allTracks || []).filter(
            t => t.artist_id === artist.id || t.artist_name === artist.name
          );
          setAlbums(artistAlbums);
          setTracks(artistTracks);
        }
      } catch (err) {
        console.log('Error cargando datos de artista:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchArtistData();
    return () => {
      isMounted = false;
    };
  }, [artist, library]);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <TouchableOpacity
        style={[styles.backButton, { top: insets.top + SPACING.xs }]}
        onPress={() => navigation.goBack()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Text style={styles.backIcon}>←</Text>
      </TouchableOpacity>

      <View style={[styles.avatarContainer, { marginTop: insets.top + SPACING.lg }]}>
        <View style={styles.avatarPlaceholder}>
          <Text style={styles.avatarIcon}>🎤</Text>
        </View>
      </View>

      <Text style={styles.artistName} numberOfLines={2}>
        {artist?.name || 'Artista'}
      </Text>
      <Text style={styles.artistStats}>
        {albums.length} {albums.length === 1 ? 'álbum' : 'álbumes'} • {tracks.length} canciones
      </Text>

      {/* Sección Álbumes */}
      {albums.length > 0 && (
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Discografía</Text>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={albums}
            keyExtractor={item => String(item.id || item.title)}
            contentContainerStyle={styles.horizontalList}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.albumCard}
                onPress={() => navigation.navigate('AlbumDetail', { album: item })}
                activeOpacity={0.7}
              >
                <View style={styles.albumArtworkContainer}>
                  {item.cover_path ? (
                    <Image
                      source={{ uri: item.cover_path }}
                      style={styles.albumArtwork}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.albumArtworkPlaceholder}>
                      <Text style={styles.albumPlaceholderIcon}>💿</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.albumCardTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.albumCardYear}>{item.release_year || 'Álbum'}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {tracks.length > 0 && (
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Canciones</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <AppBackground />
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.brandRed} />
        </View>
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={item => String(item.id || item.title)}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 90 },
          ]}
          renderItem={({ item, index }) => {
            const isCurrentPlaying =
              (currentTrack?.id || currentTrack?.title) === (item.id || item.title);

            return (
              <TouchableOpacity
                style={styles.trackItem}
                onPress={() => playTrack(item, tracks)}
                activeOpacity={0.7}
              >
                <Text style={[styles.trackNum, isCurrentPlaying && styles.activeText]}>
                  {index + 1}
                </Text>

                <View style={styles.trackInfo}>
                  <Text
                    style={[styles.trackTitle, isCurrentPlaying && styles.activeText]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text style={styles.trackAlbum} numberOfLines={1}>
                    {item.album_title || 'Sencillo'}
                  </Text>
                </View>

                {isCurrentPlaying && (
                  <Text style={styles.playingIndicator}>{isPlaying ? '🔊' : '⏸'}</Text>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: SPACING.md,
  },
  headerContainer: {
    alignItems: 'center',
    paddingBottom: SPACING.sm,
  },
  backButton: {
    position: 'absolute',
    left: SPACING.xs,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  backIcon: {
    fontSize: 24,
    color: COLORS.textPrimary,
  },
  avatarContainer: {
    width: 130,
    height: 130,
    borderRadius: 65,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceDark,
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    marginBottom: SPACING.md,
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.glassBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarIcon: {
    fontSize: 50,
  },
  artistName: {
    fontSize: FONTS.sizes.xl,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  artistStats: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  sectionContainer: {
    width: '100%',
    marginTop: SPACING.md,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  horizontalList: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  albumCard: {
    width: 120,
  },
  albumArtworkContainer: {
    width: 120,
    height: 120,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceDark,
  },
  albumArtwork: {
    width: '100%',
    height: '100%',
  },
  albumArtworkPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.glassBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumPlaceholderIcon: {
    fontSize: 32,
  },
  albumCardTitle: {
    fontSize: FONTS.sizes.xs + 1,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 6,
  },
  albumCardYear: {
    fontSize: FONTS.sizes.xs - 1,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  trackItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  trackNum: {
    width: 28,
    fontSize: FONTS.sizes.sm,
    color: COLORS.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  trackInfo: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  trackTitle: {
    fontSize: FONTS.sizes.sm + 1,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  trackAlbum: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  activeText: {
    color: COLORS.brandRed,
    fontWeight: '700',
  },
  playingIndicator: {
    fontSize: 16,
    marginRight: SPACING.sm,
  },
});

