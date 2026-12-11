// src/services/playbackService.js
// Servicio de reproducción en segundo plano y eventos de sistema (Zenda Blueprint)

import TrackPlayer, { Event } from 'react-native-track-player';

let wasPausedByDuck = false;

export const playbackService = async function () {
  TrackPlayer.addEventListener(Event.RemotePlay, () => {
    wasPausedByDuck = false;
    TrackPlayer.play();
  });

  TrackPlayer.addEventListener(Event.RemotePause, () => {
    wasPausedByDuck = false;
    TrackPlayer.pause();
  });

  TrackPlayer.addEventListener(Event.RemoteNext, () => {
    TrackPlayer.skipToNext();
  });

  TrackPlayer.addEventListener(Event.RemotePrevious, () => {
    TrackPlayer.skipToPrevious();
  });

  TrackPlayer.addEventListener(Event.RemoteSeek, event => {
    if (event?.position !== undefined) {
      TrackPlayer.seekTo(event.position);
    }
  });

  TrackPlayer.addEventListener(Event.RemoteStop, () => {
    wasPausedByDuck = false;
    TrackPlayer.stop();
  });

  // Pausar automáticamente cuando otra app reproduce audio o entra una llamada (Audio Focus)
  TrackPlayer.addEventListener(Event.RemoteDuck, async event => {
    if (!event) return;
    if (event.permanent) {
      wasPausedByDuck = false;
      await TrackPlayer.pause();
      return;
    }

    if (event.paused) {
      wasPausedByDuck = true;
      await TrackPlayer.pause();
    } else if (wasPausedByDuck) {
      wasPausedByDuck = false;
      await TrackPlayer.play();
    }
  });
};
