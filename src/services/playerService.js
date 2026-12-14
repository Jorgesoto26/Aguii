// src/services/playerService.js
// Controlador central de reproducción multimedia de Agüií (Zenda Blueprint)

import TrackPlayer, {
  Capability,
  State,
  AppKilledPlaybackBehavior,
} from 'react-native-track-player';
import { driveService } from './driveService';
import { getDbConnection } from '../database/db';
import { eventBus, EVENTS } from '../utils/eventBus';
import { supabase } from '../lib/supabase';

let isPlayerSetup = false;
let currentQueue = [];
let currentTrackIndex = -1;
let isShuffleActive = false;
let originalQueueBeforeShuffle = [];

export const playerService = {
  /**
   * Inicializa TrackPlayer con capacidades nativas y notificación multimedia (Zenda)
   */
  async setupPlayer() {
    if (isPlayerSetup) return true;

    try {
      await TrackPlayer.setupPlayer({
        waitForBuffer: true,
        minBuffer: 15,
        maxBuffer: 50,
        playBuffer: 5,
        backBuffer: 30,
      });

      await TrackPlayer.updateOptions({
        android: {
          appKilledPlaybackBehavior:
            AppKilledPlaybackBehavior.ContinuePlayback,
          alwaysPauseOnInterruption: true,
          stopForegroundGracePeriod: 5,
        },
        capabilities: [
          Capability.Play,
          Capability.Pause,
          Capability.SkipToNext,
          Capability.SkipToPrevious,
          Capability.SeekTo,
          Capability.Stop,
        ],
        compactCapabilities: [
          Capability.Play,
          Capability.SkipToNext,
        ],
        notificationCapabilities: [
          Capability.Play,
          Capability.SkipToNext,
          Capability.SkipToPrevious,
        ],
      });

      isPlayerSetup = true;
      return true;
    } catch (err) {
      // Si ya estaba configurado en recarga rápida (Fast Refresh), ignorar error
      if (err.message && err.message.includes('already')) {
        isPlayerSetup = true;
        return true;
      }
      console.log('Error inicializando TrackPlayer:', err);
      return false;
    }
  },

  /**
   * Construye el objeto de pista con cabeceras de Google Drive o URL de audio
   */
  async formatTrackForPlayer(track, driveToken) {
    let streamUrl = track.playback_url || track.url;
    let headers;

    const driveFileId = track.drive_file_id || track.driveFileId;

    if (driveFileId && driveToken) {
      // Streaming directo nativo con cabeceras HTTP Range hacia Google Drive (ADR-001)
      streamUrl = `https://www.googleapis.com/drive/v3/files/${driveFileId}?alt=media`;
      headers = {
        Authorization: `Bearer ${driveToken}`,
      };
    } else if (!streamUrl) {
      // Audio de muestra de respaldo en modo desarrollo si no hay token aún
      streamUrl = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';
    }

    return {
      id: String(track.id || Date.now()),
      url: streamUrl,
      type: track.type,
      userAgent: track.userAgent,
      isLive: Boolean(track.isLive),
      fallbackStreams: Array.isArray(track.fallbackStreams)
        ? track.fallbackStreams
        : undefined,
      activeSourceUrl: track.activeSourceUrl || streamUrl,
      title: track.title || track.trackTitle || 'Pista sin título',
      artist: track.artist_name || track.artistName || track.artist || 'Artista desconocido',
      album: track.album_title || track.albumTitle || track.album || 'Álbum',
      artwork: track.cover_path || track.cover_url || track.artwork || undefined,
      duration: track.duration_ms ? Math.round(track.duration_ms / 1000) : 0,
      headers,
      // Metadata adicional preservada
      rawItem: track.rawItem || track,
    };
  },

  /**
   * Reproduce una canción específica dentro de una lista o cola
   */
  async playTrack(track, queue = []) {
    await this.setupPlayer();

    const driveToken = await driveService.getAccessToken();

    // 1. Establecer la cola actual
    if (queue.length > 0) {
      currentQueue = [...queue];
    } else if (currentQueue.length === 0) {
      currentQueue = [track];
    }

    currentTrackIndex = currentQueue.findIndex(t => (t.id || t.title) === (track.id || track.title));
    if (currentTrackIndex === -1) {
      currentQueue.unshift(track);
      currentTrackIndex = 0;
    }

    // 2. Formatear la pista seleccionada
    const formattedTrack = await this.formatTrackForPlayer(track, driveToken);

    // 3. Cargar en TrackPlayer
    await TrackPlayer.reset();
    await TrackPlayer.add(formattedTrack);
    await TrackPlayer.play();

    // 4. Notificar a la app
    eventBus.emit(EVENTS.TRACK_CHANGED, {
      track: formattedTrack,
      rawTrack: track,
      queue: currentQueue,
      index: currentTrackIndex,
    });

    // 5. Registrar sesión y estadísticas (Dual Storage Zenda)
    this.recordPlaybackSession(track).catch(() => {});
  },

  /**
   * Carga una lista completa de reproducción (por ejemplo un álbum) e inicia
   */
  async playQueue(tracks, startIndex = 0) {
    if (!tracks || tracks.length === 0) return;
    await this.setupPlayer();

    const driveToken = await driveService.getAccessToken();
    currentQueue = [...tracks];
    currentTrackIndex = Math.max(0, Math.min(startIndex, tracks.length - 1));

    const formattedTracks = await Promise.all(
      tracks.map(t => this.formatTrackForPlayer(t, driveToken))
    );

    await TrackPlayer.reset();
    await TrackPlayer.add(formattedTracks);

    if (currentTrackIndex > 0) {
      await TrackPlayer.skip(currentTrackIndex);
    }
    await TrackPlayer.play();

    eventBus.emit(EVENTS.QUEUE_UPDATED, {
      queue: currentQueue,
      currentIndex: currentTrackIndex,
    });

    this.recordPlaybackSession(tracks[currentTrackIndex]).catch(() => {});
  },

  /**
   * Alterna entre reproducir y pausar
   */
  async togglePlayPause() {
    await this.setupPlayer();
    const stateObj = await TrackPlayer.getPlaybackState();
    const state = typeof stateObj === 'object' && stateObj !== null ? stateObj.state : stateObj;

    if (state === State.Playing) {
      await TrackPlayer.pause();
    } else {
      await TrackPlayer.play();
    }
  },

  /**
   * Salta a la siguiente canción en la cola
   */
  async skipToNext() {
    if (currentQueue.length === 0) return;

    if (currentTrackIndex < currentQueue.length - 1) {
      currentTrackIndex += 1;
      await this.playTrack(currentQueue[currentTrackIndex], currentQueue);
    } else {
      // Fin de la cola: reiniciar al inicio si no hay repetición
      currentTrackIndex = 0;
      await this.playTrack(currentQueue[0], currentQueue);
    }
  },

  /**
   * Retrocede a la canción anterior o reinicia la actual si pasaron > 3 seg
   */
  async skipToPrevious() {
    if (currentQueue.length === 0) return;

    const progress = await TrackPlayer.getProgress();
    if (progress.position > 3) {
      await TrackPlayer.seekTo(0);
      return;
    }

    if (currentTrackIndex > 0) {
      currentTrackIndex -= 1;
      await this.playTrack(currentQueue[currentTrackIndex], currentQueue);
    } else {
      await TrackPlayer.seekTo(0);
    }
  },

  /**
   * Salta a una posición específica en segundos
   */
  async seekTo(seconds) {
    await TrackPlayer.seekTo(seconds);
  },

  /**
   * Activa o desactiva la reproducción aleatoria (Shuffle)
   */
  toggleShuffle() {
    isShuffleActive = !isShuffleActive;
    if (isShuffleActive) {
      originalQueueBeforeShuffle = [...currentQueue];
      // Mezclar aleatoriamente preservando la canción actual primero
      const current = currentQueue[currentTrackIndex];
      const remaining = currentQueue.filter((_, idx) => idx !== currentTrackIndex);
      for (let i = remaining.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
      }
      currentQueue = current ? [current, ...remaining] : remaining;
      currentTrackIndex = 0;
    } else if (originalQueueBeforeShuffle.length > 0) {
      currentQueue = [...originalQueueBeforeShuffle];
    }
    return isShuffleActive;
  },

  /**
   * Configura el modo de repetición
   */
  async setRepeatMode(mode) {
    // Mode: RepeatMode.Off, RepeatMode.Track, RepeatMode.Queue
    await TrackPlayer.setRepeatMode(mode);
  },

  /**
   * Registra el evento de reproducción localmente y en Supabase (Zenda)
   */
  async recordPlaybackSession(track) {
    if (!track?.id || track.isLive || track.rawItem?.isRadio) return;

    // 1. Incrementar contador local en SQLite
    try {
      const db = await getDbConnection();
      await db.executeSql(
        'UPDATE local_tracks SET play_count = COALESCE(play_count, 0) + 1, last_played_at = ? WHERE id = ?',
        [new Date().toISOString(), track.id]
      );
    } catch (e) {
      console.log('Error actualizando contador local:', e);
    }

    // 2. Registrar evento en Supabase (si hay conexión)
    try {
      const session = (await supabase.auth.getSession())?.data?.session;
      if (session?.user?.id) {
        await supabase.from('playback_events').insert({
          library_id: track.library_id,
          user_id: session.user.id,
          media_item_id: track.id,
          event_type: 'play_start',
          position_seconds: 0,
          created_at: new Date().toISOString(),
        });
      }
    } catch {
      // Ignorar si está offline
    }
  },

  /**
   * Devuelve la cola actual y el índice activo
   */
  getQueueInfo() {
    return {
      queue: currentQueue,
      currentIndex: currentTrackIndex,
      isShuffle: isShuffleActive,
    };
  },
};

export default playerService;

