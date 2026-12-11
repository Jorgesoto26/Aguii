// src/context/PlayerContext.js
// Contexto reactivo global del reproductor multimedia (Zenda Blueprint)

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import TrackPlayer, {
  State,
  RepeatMode,
  Event,
  usePlaybackState,
  useProgress,
  useActiveTrack,
  useTrackPlayerEvents,
} from 'react-native-track-player';
import { playerService } from '../services/playerService';
import { radioService } from '../services/radioService';
import { eventBus, EVENTS } from '../utils/eventBus';

const PlayerContext = createContext({
  currentTrack: null,
  playbackState: null,
  isPlaying: false,
  isShuffle: false,
  repeatMode: RepeatMode.Off,
  isFullPlayerVisible: false,
  openFullPlayer: () => {},
  closeFullPlayer: () => {},
  playTrack: async () => {},
  playQueue: async () => {},
  togglePlayPause: async () => {},
  seekTo: async () => {},
  skipToNext: async () => {},
  skipToPrevious: async () => {},
  toggleShuffle: () => {},
  toggleRepeat: async () => {},
});

const PlayerProgressContext = createContext({
  position: 0,
  duration: 0,
  buffered: 0,
});

const PlayerProgressProvider = ({ fallbackDuration = 0, children }) => {
  const progress = useProgress(300);

  const progressValue = useMemo(
    () => ({
      position: progress.position || 0,
      duration: progress.duration || fallbackDuration || 0,
      buffered: progress.buffered || 0,
    }),
    [progress.position, progress.duration, progress.buffered, fallbackDuration]
  );

  return (
    <PlayerProgressContext.Provider value={progressValue}>
      {children}
    </PlayerProgressContext.Provider>
  );
};

export const PlayerProvider = ({ children }) => {
  const playbackStateObj = usePlaybackState();
  const activeTrackFromHook = useActiveTrack();

  const [activeTrack, setActiveTrack] = useState(null);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState(RepeatMode.Off);
  const [isFullPlayerVisible, setIsFullPlayerVisible] = useState(false);
  const lastIcyTitleRef = useRef('');

  // Determinar si está reproduciendo según el estado de TrackPlayer v4
  const stateVal =
    typeof playbackStateObj === 'object' && playbackStateObj !== null
      ? playbackStateObj.state
      : playbackStateObj;
  const isPlaying = stateVal === State.Playing;

  // Inicializar el reproductor al montar
  useEffect(() => {
    playerService.setupPlayer();

    // Escuchar eventos reactivos de cambio de pista desde eventBus
    const unsubTrack = eventBus.on(EVENTS.TRACK_CHANGED, data => {
      if (data?.track) {
        setActiveTrack(data.track);
      }
    });

    return () => {
      unsubTrack();
    };
  }, []);

  // Mantener sincronizada la pista activa si el hook de TrackPlayer la detecta
  useEffect(() => {
    if (activeTrackFromHook) {
      lastIcyTitleRef.current = '';
      setActiveTrack(activeTrackFromHook);
    }
  }, [activeTrackFromHook]);

  // Escuchar metadatos ICY en vivo (título de canción, artista y portada enviada por la emisora)
  useTrackPlayerEvents(
    [Event.MetadataCommonReceived, Event.PlaybackMetadataReceived],
    async event => {
      const current = activeTrack;
      if (!current) return;

      const isRadio =
        current.isLive ||
        current.rawItem?.isRadio ||
        String(current.id || '').startsWith('radio_');
      if (!isRadio) return;

      const meta = event?.metadata || event;
      let rawTitle = (meta?.title || '').trim();
      let rawArtist = (meta?.artist || '').trim();
      const rawArtwork = (meta?.artworkUri || meta?.artwork || '').trim();

      if (!rawTitle && !rawArtist) return;

      // Ignorar textos genéricos o iguales al nombre de la emisora
      const stationName = current.rawItem?.name || current.title || 'Radio';
      const lowerTitle = rawTitle.toLowerCase();
      if (
        !rawTitle ||
        lowerTitle === 'unknown' ||
        lowerTitle === 'stream' ||
        lowerTitle.startsWith('http') ||
        lowerTitle === stationName.toLowerCase()
      ) {
        return;
      }

      // Muchas emisoras envían "Artista - Canción" en el campo title
      if (!rawArtist && rawTitle.includes(' - ')) {
        const parts = rawTitle.split(' - ');
        rawArtist = parts[0].trim();
        rawTitle = parts.slice(1).join(' - ').trim();
      }

      const dedupeKey = `${rawArtist}::${rawTitle}`;
      if (lastIcyTitleRef.current === dedupeKey) return;
      lastIcyTitleRef.current = dedupeKey;

      const stationLogo = current.rawItem?.logo || current.artwork;
      let resolvedArtwork = rawArtwork || stationLogo;

      // Si la emisora no envió portada propia, buscar carátula de la canción en iTunes
      if (!rawArtwork && rawTitle) {
        const fetchedArt = await radioService.fetchSongArtwork(rawArtist, rawTitle);
        if (fetchedArt) {
          resolvedArtwork = fetchedArt;
        }
      }

      const displayArtist = rawArtist
        ? `${rawArtist} • ${stationName}`
        : `${stationName} • En Vivo 🔴`;

      setActiveTrack(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          title: rawTitle,
          artist: displayArtist,
          artwork: resolvedArtwork || prev.artwork,
          liveSongTitle: rawTitle,
          liveSongArtist: rawArtist,
        };
      });

      try {
        await TrackPlayer.updateNowPlayingMetadata({
          title: rawTitle,
          artist: displayArtist,
          artwork: resolvedArtwork || undefined,
        });
      } catch {
        // Ignorar si la pista cambió mientras se resolvía la portada
      }
    }
  );

  const openFullPlayer = useCallback(() => {
    setIsFullPlayerVisible(true);
  }, []);

  const closeFullPlayer = useCallback(() => {
    setIsFullPlayerVisible(false);
  }, []);

  const playTrack = useCallback(async (track, queue = []) => {
    await playerService.playTrack(track, queue);
  }, []);

  const playQueue = useCallback(async (tracks, startIndex = 0) => {
    await playerService.playQueue(tracks, startIndex);
  }, []);

  const togglePlayPause = useCallback(async () => {
    await playerService.togglePlayPause();
  }, []);

  const seekTo = useCallback(async seconds => {
    await playerService.seekTo(seconds);
  }, []);

  const skipToNext = useCallback(async () => {
    await playerService.skipToNext();
  }, []);

  const skipToPrevious = useCallback(async () => {
    await playerService.skipToPrevious();
  }, []);

  const toggleShuffle = useCallback(() => {
    const nextVal = playerService.toggleShuffle();
    setIsShuffle(nextVal);
  }, []);

  const toggleRepeat = useCallback(async () => {
    let nextMode = RepeatMode.Off;
    if (repeatMode === RepeatMode.Off) {
      nextMode = RepeatMode.Queue;
    } else if (repeatMode === RepeatMode.Queue) {
      nextMode = RepeatMode.Track;
    } else {
      nextMode = RepeatMode.Off;
    }
    await playerService.setRepeatMode(nextMode);
    setRepeatMode(nextMode);
  }, [repeatMode]);

  const contextValue = useMemo(
    () => ({
      currentTrack: activeTrack,
      playbackState: stateVal,
      isPlaying,
      isShuffle,
      repeatMode,
      isFullPlayerVisible,
      openFullPlayer,
      closeFullPlayer,
      playTrack,
      playQueue,
      togglePlayPause,
      seekTo,
      skipToNext,
      skipToPrevious,
      toggleShuffle,
      toggleRepeat,
    }),
    [
      activeTrack,
      stateVal,
      isPlaying,
      isShuffle,
      repeatMode,
      isFullPlayerVisible,
      openFullPlayer,
      closeFullPlayer,
      playTrack,
      playQueue,
      togglePlayPause,
      seekTo,
      skipToNext,
      skipToPrevious,
      toggleShuffle,
      toggleRepeat,
    ]
  );

  return (
    <PlayerContext.Provider value={contextValue}>
      <PlayerProgressProvider fallbackDuration={activeTrack?.duration || 0}>
        {children}
      </PlayerProgressProvider>
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => useContext(PlayerContext);
export const usePlayerProgress = () => useContext(PlayerProgressContext);
export default PlayerContext;

