// src/screens/music/AlbumDetailScreen.js
// Pantalla de detalle de Álbum con listado de pistas y reproducción (Zenda Blueprint)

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
import { musicService } from '../../services/musicService';
import AppBackground from '../../components/AppBackground';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme/aguiiTheme';

const formatDuration = durationMs => {
  if (!durationMs) return '';
  const totalSecs = Math.round(durationMs / 1000);
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export default function AlbumDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { album } = route.params || {};
  const { playTrack, playQueue, currentTrack, isPlaying } = usePlayer();

  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchAlbumTracks = async () => {
      if (!album?.id) {
        setLoading(false);
        return;
      }
      try {
        const trackList = await musicService.getAlbumTracks(album.id);
        if (isMounted) setTracks(trackList);
      } catch (err) {
        console.log('Error cargando pistas de álbum:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchAlbumTracks();
    return () => {
      isMounted = false;
    };
  }, [album]);

  const handlePlayAll = () => {
    if (tracks.length > 0) {
      playQueue(tracks, 0);
    }
  };

  const handleShuffleAll = () => {
    if (tracks.length > 0) {
      const shuffled = [...tracks].sort(() => Math.random() - 0.5);
      playQueue(shuffled, 0);
    }
  };

  const renderTrackItem = ({ item, index }) => {
    const isCurrentPlaying =
      (currentTrack?.id || currentTrack?.title) === (item.id || item.title);

    return (
      <TouchableOpacity
        style={styles.trackItem}
        onPress={() => playTrack(item, tracks)}
        activeOpacity={0.7}
      >
        <Text style={[styles.trackNum, isCurrentPlaying && styles.activeText]}>
          {item.track_number || index + 1}
        </Text>

        <View style={styles.trackInfo}>
          <Text
            style={[styles.trackTitle, isCurrentPlaying && styles.activeText]}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {item.artist_name || album?.artist_name}
          </Text>
        </View>

        {isCurrentPlaying && (
          <Text style={styles.playingIndicator}>{isPlaying ? '🔊' : '⏸'}</Text>
        )}

        <Text style={styles.trackDuration}>
          {formatDuration(item.duration_ms)}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <TouchableOpacity
        style={[styles.backButton, { top: insets.top + SPACING.xs }]}
        onPress={() => navigation.goBack()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Text style={styles.backIcon}>←</Text>
      </TouchableOpacity>

      <View style={[styles.artworkContainer, { marginTop: insets.top + SPACING.lg }]}>
        {album?.cover_path ? (
          <Image
            source={{ uri: album.cover_path }}
            style={styles.artwork}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.artworkPlaceholder}>
            <Text style={styles.artworkPlaceholderIcon}>💿</Text>
          </View>
        )}
      </View>

      <Text style={styles.albumTitle} numberOfLines={2}>
        {album?.title || 'Álbum'}
      </Text>
      <Text style={styles.albumArtist}>
        {album?.artist_name || 'Artista'}
        {album?.release_year ? ` • ${album.release_year}` : ''}
      </Text>
      <Text style={styles.albumStats}>
        {tracks.length} {tracks.length === 1 ? 'canción' : 'canciones'}
      </Text>

      {/* Botones de Acción */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.playButton}
          onPress={handlePlayAll}
          activeOpacity={0.8}
        >
          <Text style={styles.playButtonText}>▶ Reproducir</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.shuffleButton}
          onPress={handleShuffleAll}
          activeOpacity={0.8}
        >
          <Text style={styles.shuffleButtonText}>🔀 Aleatorio</Text>
        </TouchableOpacity>
      </View>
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
          renderItem={renderTrackItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 90 },
          ]}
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
    paddingBottom: SPACING.lg,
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
  artworkContainer: {
    width: 180,
    height: 180,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceDark,
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: SPACING.md,
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  artworkPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.glassBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artworkPlaceholderIcon: {
    fontSize: 64,
  },
  albumTitle: {
    fontSize: FONTS.sizes.xl,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  albumArtist: {
    fontSize: FONTS.sizes.md,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  albumStats: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  playButton: {
    backgroundColor: COLORS.brandRed,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.full,
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  playButtonText: {
    color: COLORS.textPrimary,
    fontWeight: '700',
    fontSize: FONTS.sizes.sm,
  },
  shuffleButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  shuffleButtonText: {
    color: COLORS.textPrimary,
    fontWeight: '600',
    fontSize: FONTS.sizes.sm,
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
  trackArtist: {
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
  trackDuration: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
  },
});

