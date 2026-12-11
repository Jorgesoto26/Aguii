// src/screens/video/VideoPlayerScreen.js
// Pantalla de Reproducción de Vídeo (Dark Glassmorphism & HTTP Range Streaming)

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  StatusBar,
  Dimensions,
  Linking,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Video from 'react-native-video';
import { driveService } from '../../services/driveService';
import { videoService } from '../../services/videoService';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

const { width, height } = Dimensions.get('window');

export default function VideoPlayerScreen({ route, navigation }) {
  const { mediaItemId, title, type = 'movie', initialPositionMs = 0 } = route.params || {};

  const [accessToken, setAccessToken] = useState(null);
  const [streamUrl, setStreamUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialPositionMs ? initialPositionMs / 1000 : 0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);

  const videoRef = useRef(null);
  const progressSaveTimer = useRef(null);

  // Obtener URL de streaming y token
  useEffect(() => {
    let isMounted = true;

    async function initStream() {
      try {
        setLoading(true);
        const token = await driveService.getAccessToken();
        if (!token) {
          Alert.alert('Sesión requerida', 'No se encontró un token de Google Drive activo.');
          navigation.goBack();
          return;
        }

        if (!isMounted) return;
        setAccessToken(token);

        // Obtener la fuente de Drive para el item
        const playbackInfo = await videoService.getPlaybackSource(mediaItemId);
        if (playbackInfo?.drive_file_id) {
          const directUrl = `https://www.googleapis.com/drive/v3/files/${playbackInfo.drive_file_id}?alt=media`;
          if (isMounted) setStreamUrl(directUrl);
        } else {
          Alert.alert('Error', 'No se encontró el archivo de vídeo en la base de datos.');
          navigation.goBack();
        }
      } catch (err) {
        console.log('Error inicializando streaming de vídeo:', err);
        Alert.alert('Error de reproducción', err.message || 'No se pudo cargar el vídeo.');
        navigation.goBack();
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initStream();

    return () => {
      isMounted = false;
    };
  }, [mediaItemId, navigation]);

  // Guardar progreso cada 15 segundos o al pausar
  const saveProgress = useCallback(
    (posSec, durSec) => {
      if (!mediaItemId || !durSec || durSec <= 0) return;
      const posMs = posSec * 1000;
      const durMs = durSec * 1000;
      videoService.savePlaybackProgress(mediaItemId, type, posMs, durMs);
    },
    [mediaItemId, type]
  );

  // Guardar progreso al desmontar
  useEffect(() => {
    const timer = progressSaveTimer.current;
    return () => {
      if (timer) {
        clearInterval(timer);
      }
      if (currentTime > 0 && duration > 0) {
        saveProgress(currentTime, duration);
      }
    };
  }, [currentTime, duration, saveProgress]);

  const handleSeek = secondsOffset => {
    const newPos = Math.max(0, Math.min(duration, currentTime + secondsOffset));
    setCurrentTime(newPos);
    if (videoRef.current?.seek) {
      videoRef.current.seek(newPos);
    }
  };

  const handleOpenExternal = async () => {
    if (!streamUrl || !accessToken) return;
    try {
      const authUrl = `${streamUrl}&access_token=${accessToken}`;
      const supported = await Linking.canOpenURL(authUrl);
      if (supported) {
        await Linking.openURL(authUrl);
      } else {
        Alert.alert('Aviso', 'No hay una aplicación externa para reproducir este flujo de vídeo.');
      }
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const formatTime = seconds => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (hrs > 0) {
      return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar hidden />

      {/* Contenedor del reproductor */}
      <View style={styles.playerContainer}>
        {streamUrl && accessToken ? (
          <Video
            ref={videoRef}
            source={{
              uri: streamUrl,
              headers: { Authorization: `Bearer ${accessToken}` },
            }}
            style={styles.nativeVideo}
            resizeMode="contain"
            paused={paused}
            preventsDisplaySleepDuringVideoPlayback={true}
            bufferConfig={{
              minBufferMs: 15000,
              maxBufferMs: 50000,
              bufferForPlaybackMs: 2500,
              bufferForPlaybackAfterRebufferMs: 5000,
            }}
            onLoad={data => {
              setDuration(data.duration);
              setLoading(false);
              if (initialPositionMs > 0 && videoRef.current?.seek) {
                videoRef.current.seek(initialPositionMs / 1000);
              }
            }}
            onProgress={data => {
              setCurrentTime(data.currentTime);
              if (Math.floor(data.currentTime) % 15 === 0) {
                saveProgress(data.currentTime, data.seekableDuration || duration);
              }
            }}
            onError={e => {
              console.log('Error nativo react-native-video:', e);
              Alert.alert('Error de reproducción', 'No se pudo reproducir el flujo multimedia.');
            }}
          />
        ) : null}

        {loading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator color={COLORS.brandRed} size="large" />
          </View>
        )}

        {/* Superposición de controles táctiles */}
        <TouchableOpacity
          style={styles.controlsTouchOverlay}
          activeOpacity={1}
          onPress={() => setShowControls(prev => !prev)}
        >
          {showControls && (
            <View style={styles.controlsLayer}>
              {/* Barra superior */}
              <View style={styles.topBar}>
                <TouchableOpacity
                  style={styles.iconCircle}
                  onPress={() => navigation.goBack()}
                  activeOpacity={0.7}
                >
                  <Text style={styles.controlIconText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.videoTitleText} numberOfLines={1}>
                  {title || 'Reproduciendo vídeo'}
                </Text>
                <TouchableOpacity
                  style={styles.externalIconButton}
                  onPress={handleOpenExternal}
                  activeOpacity={0.7}
                >
                  <Text style={styles.externalIconText}>↗️</Text>
                </TouchableOpacity>
                <View style={styles.badgeQuality}>
                  <Text style={styles.badgeQualityText}>1080p</Text>
                </View>
              </View>

              {/* Controles centrales */}
              <View style={styles.centerControls}>
                <TouchableOpacity
                  style={styles.skipButton}
                  onPress={() => handleSeek(-10)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.skipIconText}>⏮ 10s</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.playPauseCircle}
                  onPress={() => setPaused(prev => !prev)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.playPauseIconText}>{paused ? '▶' : '⏸'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.skipButton}
                  onPress={() => handleSeek(10)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.skipIconText}>10s ⏭</Text>
                </TouchableOpacity>
              </View>

              {/* Barra inferior de progreso */}
              <View style={styles.bottomBar}>
                <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
                <View style={styles.timelineBar}>
                  <View style={[styles.timelineProgress, { width: `${progressPercent}%` }]} />
                </View>
                <Text style={styles.timeText}>{formatTime(duration)}</Text>
              </View>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  playerContainer: {
    width,
    height,
    position: 'relative',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeVideo: {
    ...StyleSheet.absoluteFillObject,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  controlsTouchOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  controlsLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlIconText: {
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  videoTitleText: {
    flex: 1,
    marginHorizontal: SPACING.md,
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  externalIconButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.xs,
  },
  externalIconText: {
    fontSize: 14,
  },
  badgeQuality: {
    backgroundColor: COLORS.brandRed,
    paddingHorizontal: SPACING.xs + 4,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  badgeQualityText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
  },
  centerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xl,
  },
  skipButton: {
    padding: SPACING.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: RADIUS.full,
  },
  skipIconText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.xs,
    fontWeight: '700',
  },
  playPauseCircle: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandRed,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  playPauseIconText: {
    color: COLORS.textPrimary,
    fontSize: 26,
    marginLeft: 2,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  timelineBar: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: RADIUS.full,
    marginHorizontal: SPACING.md,
    overflow: 'hidden',
  },
  timelineProgress: {
    height: '100%',
    backgroundColor: COLORS.brandRed,
  },
  timeText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
  },
});
