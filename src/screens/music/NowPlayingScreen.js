// src/screens/music/NowPlayingScreen.js
// Pantalla completa de reproducción actual Dark Glassmorphic (Zenda Blueprint)

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Modal,
  StatusBar,
  Dimensions,
  PanResponder,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RepeatMode } from 'react-native-track-player';

import { usePlayer, usePlayerProgress } from '../../context/PlayerContext';
import { useAuth } from '../../context/AuthContext';
import { musicService } from '../../services/musicService';
import AppBackground from '../../components/AppBackground';
import { COLORS, FONTS, SPACING, RADIUS } from '../../theme/aguiiTheme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const formatTime = secs => {
  if (!secs || isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export default function NowPlayingScreen() {
  const insets = useSafeAreaInsets();
  const { library } = useAuth();
  const {
    currentTrack,
    isPlaying,
    isShuffle,
    repeatMode,
    isFullPlayerVisible,
    closeFullPlayer,
    togglePlayPause,
    seekTo,
    skipToNext,
    skipToPrevious,
    toggleShuffle,
    toggleRepeat,
  } = usePlayer();
  const { position, duration } = usePlayerProgress();

  const [isFavorite, setIsFavorite] = useState(false);
  const [seekingPosition, setSeekingPosition] = useState(null);

  const isRadioTrack = Boolean(
    currentTrack?.isLive ||
      currentTrack?.rawItem?.isRadio ||
      String(currentTrack?.id || '').startsWith('radio_')
  );

  useEffect(() => {
    if (currentTrack?.rawItem) {
      setIsFavorite(Boolean(currentTrack.rawItem.is_favorite));
    }
  }, [currentTrack]);

  const handleToggleFavorite = async () => {
    if (!currentTrack?.rawItem?.id) return;
    const mediaId = currentTrack.rawItem.id;
    const nextState = !isFavorite;
    setIsFavorite(nextState);

    try {
      await musicService.toggleFavorite(library?.id, mediaId, isFavorite);
    } catch {
      setIsFavorite(!nextState);
    }
  };

  const currentPos = seekingPosition !== null ? seekingPosition : position;
  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentPos / duration) * 100)) : 0;

  // Responder para deslizar la barra de progreso
  const progressBarWidth = SCREEN_WIDTH - SPACING.xl * 2;
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: evt => {
      const touchX = evt.nativeEvent.locationX;
      const pct = Math.max(0, Math.min(1, touchX / progressBarWidth));
      setSeekingPosition(pct * (duration || 1));
    },
    onPanResponderMove: (_, gestureState) => {
      const touchX = gestureState.dx;
      const basePos = (position / (duration || 1)) * progressBarWidth;
      const newX = Math.max(0, Math.min(progressBarWidth, basePos + touchX));
      const pct = newX / progressBarWidth;
      setSeekingPosition(pct * (duration || 1));
    },
    onPanResponderRelease: () => {
      if (seekingPosition !== null) {
        seekTo(seekingPosition);
        setSeekingPosition(null);
      }
    },
  });

  if (!currentTrack) return null;

  return (
    <Modal
      visible={isFullPlayerVisible}
      animationType="slide"
      transparent={false}
      onRequestClose={closeFullPlayer}
    >
      <View style={styles.container}>
        <AppBackground />
        <StatusBar barStyle="light-content" backgroundColor="#0D0E12" />

        {/* Encabezado */}
        <View style={[styles.header, { paddingTop: insets.top + SPACING.xs }]}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={closeFullPlayer}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={styles.headerIcon}>⌄</Text>
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerSub}>REPRODUCIENDO DESDE</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {currentTrack.album || 'Biblioteca Agüií'}
            </Text>
          </View>

          <TouchableOpacity style={styles.headerButton}>
            <Text style={styles.headerIcon}>⋮</Text>
          </TouchableOpacity>
        </View>

        {/* Portada central con Glassmorphism y resplandor */}
        <View style={styles.artworkSection}>
          <View style={styles.artworkWrapper}>
            {currentTrack.artwork ? (
              <Image
                source={{ uri: currentTrack.artwork }}
                style={styles.artwork}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.artworkPlaceholder}>
                <Text style={styles.artworkPlaceholderIcon}>🎵</Text>
              </View>
            )}
          </View>
        </View>

        {/* Metadatos de la Pista y Botón de Favorito */}
        <View style={styles.metaSection}>
          <View style={styles.metaInfo}>
            <Text style={styles.trackTitle} numberOfLines={1}>
              {currentTrack.title || 'Pista'}
            </Text>
            <Text style={styles.trackArtist} numberOfLines={1}>
              {currentTrack.artist || 'Artista'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={handleToggleFavorite}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text
              style={[
                styles.favoriteIcon,
                isFavorite && { color: COLORS.brandRed },
              ]}
            >
              {isFavorite ? '♥' : '♡'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Barra de progreso interactiva (o Indicador EN VIVO para Radio) */}
        {isRadioTrack ? (
          <View style={styles.liveStreamSection}>
            <View style={styles.liveStreamPill}>
              <Text style={styles.liveDot}>🔴</Text>
              <Text style={styles.liveStreamText}>TRANSMISIÓN EN VIVO</Text>
            </View>
            <Text style={styles.liveDialText}>
              Señal de audio en directo • Colombia
            </Text>
          </View>
        ) : (
          <View style={styles.progressSection}>
            <View
              style={styles.progressBarTouchable}
              {...panResponder.panHandlers}
            >
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${progressPercent}%` }]}
                />
                <View
                  style={[
                    styles.progressKnob,
                    { left: `${progressPercent}%` },
                  ]}
                />
              </View>
            </View>

            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatTime(currentPos)}</Text>
              <Text style={styles.timeText}>
                -{formatTime(Math.max(0, duration - currentPos))}
              </Text>
            </View>
          </View>
        )}

        {/* Controles de Reproducción */}
        <View style={styles.controlsSection}>
          {/* Shuffle */}
          <TouchableOpacity
            style={styles.secondaryControl}
            onPress={toggleShuffle}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.controlIconSecondary,
                isShuffle && styles.activeControlColor,
              ]}
            >
              🔀
            </Text>
          </TouchableOpacity>

          {/* Anterior */}
          <TouchableOpacity
            style={styles.mainControl}
            onPress={skipToPrevious}
            activeOpacity={0.7}
          >
            <Text style={styles.skipIcon}>⏮</Text>
          </TouchableOpacity>

          {/* Play / Pausa */}
          <TouchableOpacity
            style={styles.playPauseButton}
            onPress={togglePlayPause}
            activeOpacity={0.85}
          >
            <Text style={styles.playPauseIcon}>{isPlaying ? '⏸' : '▶'}</Text>
          </TouchableOpacity>

          {/* Siguiente */}
          <TouchableOpacity
            style={styles.mainControl}
            onPress={skipToNext}
            activeOpacity={0.7}
          >
            <Text style={styles.skipIcon}>⏭</Text>
          </TouchableOpacity>

          {/* Repeat */}
          <TouchableOpacity
            style={styles.secondaryControl}
            onPress={toggleRepeat}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.controlIconSecondary,
                repeatMode !== RepeatMode.Off && styles.activeControlColor,
              ]}
            >
              {repeatMode === RepeatMode.Track ? '🔂' : '🔁'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Pie de pantalla: Estado de streaming de Google Drive */}
        <View
          style={[
            styles.footerSection,
            { paddingBottom: insets.bottom + SPACING.md },
          ]}
        >
          <View style={styles.streamBadge}>
            <View style={styles.streamIndicatorDot} />
            <Text style={styles.streamText}>
              {currentTrack.headers?.Authorization
                ? 'Google Drive Direct Stream (HTTP Range)'
                : 'Audio en Streaming'}
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const ARTWORK_SIZE = SCREEN_WIDTH - SPACING.xl * 2;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIcon: {
    fontSize: 26,
    color: COLORS.textPrimary,
    fontWeight: '300',
  },
  headerTitleContainer: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: SPACING.sm,
  },
  headerSub: {
    fontSize: FONTS.sizes.xs - 2,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.textMuted,
  },
  headerTitle: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  artworkSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: SPACING.md,
  },
  artworkWrapper: {
    width: ARTWORK_SIZE,
    height: ARTWORK_SIZE,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceDark,
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  artworkPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  artworkPlaceholderIcon: {
    fontSize: 80,
  },
  metaSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    marginTop: SPACING.xs,
  },
  metaInfo: {
    flex: 1,
    marginRight: SPACING.md,
  },
  trackTitle: {
    fontSize: FONTS.sizes.xl,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  trackArtist: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
    fontWeight: '500',
  },
  favoriteButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteIcon: {
    fontSize: 28,
    color: COLORS.textMuted,
  },
  progressSection: {
    paddingHorizontal: SPACING.xl,
    marginTop: SPACING.md,
  },
  progressBarTouchable: {
    height: 32,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 2,
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.brandRed,
    borderRadius: 2,
  },
  progressKnob: {
    position: 'absolute',
    top: -4,
    marginLeft: -6,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.textPrimary,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 4,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -4,
  },
  timeText: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  controlsSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    marginVertical: SPACING.sm,
  },
  secondaryControl: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlIconSecondary: {
    fontSize: 22,
    color: COLORS.textMuted,
  },
  activeControlColor: {
    color: COLORS.brandRed,
  },
  mainControl: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipIcon: {
    fontSize: 28,
    color: COLORS.textPrimary,
  },
  playPauseButton: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.brandRed,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 10,
  },
  playPauseIcon: {
    fontSize: 30,
    color: COLORS.textPrimary,
  },
  footerSection: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  streamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  streamIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.brandRed,
    marginRight: SPACING.xs,
  },
  streamText: {
    fontSize: FONTS.sizes.xs - 1,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  liveStreamSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
  },
  liveStreamPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 94, 87, 0.15)',
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 94, 87, 0.40)',
  },
  liveDot: {
    fontSize: 10,
    marginRight: 6,
  },
  liveStreamText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brandRed,
    letterSpacing: 0.8,
  },
  liveDialText: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
  },
});

