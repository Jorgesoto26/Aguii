// src/services/videoService.js
// Servicio de consulta y gestión de Películas y Series (Dual Storage Zenda)

import { supabase, ensureAuthenticatedSession } from '../lib/supabase';
import { getDbConnection, getData } from '../database/db';
import { eventBus, EVENTS } from '../utils/eventBus';

export const videoService = {
  /**
   * Obtiene la lista de películas disponibles (Offline-first)
   */
  async getMovies(libraryId) {
    if (!libraryId) return [];
    try {
      const db = await getDbConnection();
      const localMovies = await getData(
        db,
        'SELECT * FROM local_movies WHERE library_id = ? ORDER BY title ASC',
        [libraryId]
      );
      if (localMovies && localMovies.length > 0) return localMovies;

      // Fallback a Supabase si no hay datos en SQLite
      await ensureAuthenticatedSession();
      const { data, error } = await supabase
        .from('movies')
        .select(`
          media_item_id,
          library_id,
          overview,
          poster_path,
          backdrop_path,
          duration_minutes,
          media_items!inner(id, title, release_year, artwork_path)
        `)
        .eq('library_id', libraryId);

      if (error || !data) return [];

      return data.map(m => ({
        id: m.media_item_id,
        library_id: m.library_id,
        title: m.media_items?.title,
        release_year: m.media_items?.release_year,
        overview: m.overview,
        poster_path: m.poster_path || m.media_items?.artwork_path,
        backdrop_path: m.backdrop_path,
        duration_minutes: m.duration_minutes,
      }));
    } catch (err) {
      console.log('videoService.getMovies error:', err);
      return [];
    }
  },

  /**
   * Obtiene la lista de series disponibles
   */
  async getSeries(libraryId) {
    if (!libraryId) return [];
    try {
      const db = await getDbConnection();
      const localSeries = await getData(
        db,
        'SELECT * FROM local_series WHERE library_id = ? ORDER BY title ASC',
        [libraryId]
      );
      if (localSeries && localSeries.length > 0) return localSeries;

      await ensureAuthenticatedSession();
      const { data, error } = await supabase
        .from('series')
        .select(`
          media_item_id,
          library_id,
          overview,
          poster_path,
          backdrop_path,
          total_seasons,
          media_items!inner(id, title, release_year, artwork_path)
        `)
        .eq('library_id', libraryId);

      if (error || !data) return [];

      return data.map(s => ({
        id: s.media_item_id,
        library_id: s.library_id,
        title: s.media_items?.title,
        overview: s.overview,
        poster_path: s.poster_path || s.media_items?.artwork_path,
        backdrop_path: s.backdrop_path,
        total_seasons: s.total_seasons,
      }));
    } catch (err) {
      console.log('videoService.getSeries error:', err);
      return [];
    }
  },

  /**
   * Obtiene las temporadas de una serie
   */
  async getSeasons(seriesId) {
    if (!seriesId) return [];
    try {
      const db = await getDbConnection();
      return await getData(
        db,
        'SELECT * FROM local_seasons WHERE series_id = ? ORDER BY season_number ASC',
        [seriesId]
      );
    } catch (err) {
      console.log('videoService.getSeasons error:', err);
      return [];
    }
  },

  /**
   * Obtiene los episodios de una temporada
   */
  async getEpisodes(seasonId) {
    if (!seasonId) return [];
    try {
      const db = await getDbConnection();
      return await getData(
        db,
        'SELECT * FROM local_episodes WHERE season_id = ? ORDER BY episode_number ASC',
        [seasonId]
      );
    } catch (err) {
      console.log('videoService.getEpisodes error:', err);
      return [];
    }
  },

  /**
   * Obtiene la lista "Continuar viendo" con progreso registrado
   */
  async getContinueWatching(libraryId) {
    if (!libraryId) return [];
    try {
      const db = await getDbConnection();
      const moviesInProgress = await getData(
        db,
        `SELECT id, library_id, title, poster_path, backdrop_path, drive_file_id, 
                last_position_ms, playback_progress, 'movie' as media_type, updated_at 
         FROM local_movies 
         WHERE library_id = ? AND last_position_ms > 0 AND playback_progress < 0.95 
         ORDER BY updated_at DESC LIMIT 10`,
        [libraryId]
      );

      const episodesInProgress = await getData(
        db,
        `SELECT id, library_id, title, still_path as poster_path, drive_file_id, 
                episode_number, season_number, last_position_ms, playback_progress, 
                'episode' as media_type, updated_at 
         FROM local_episodes 
         WHERE library_id = ? AND last_position_ms > 0 AND playback_progress < 0.95 
         ORDER BY updated_at DESC LIMIT 10`,
        [libraryId]
      );

      return [...moviesInProgress, ...episodesInProgress].sort(
        (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
      );
    } catch (err) {
      console.log('videoService.getContinueWatching error:', err);
      return [];
    }
  },

  /**
   * Guarda el progreso de reproducción en tiempo real ("Continuar viendo")
   */
  async savePlaybackProgress(mediaItemId, type, positionMs, durationMs) {
    if (!mediaItemId || !durationMs || durationMs <= 0) return;
    const progress = Math.min(1.0, Math.max(0.0, positionMs / durationMs));
    const now = new Date().toISOString();

    try {
      const db = await getDbConnection();
      const table = type === 'movie' ? 'local_movies' : 'local_episodes';

      // 1. Guardar de inmediato en SQLite local (Optimistic)
      await db.executeSql(
        `UPDATE ${table} SET last_position_ms = ?, playback_progress = ?, updated_at = ? WHERE id = ?`,
        [Math.round(positionMs), progress, now, mediaItemId]
      );

      // 2. Notificar por el eventBus
      eventBus.emit(EVENTS.PLAYBACK_PROGRESS, {
        mediaItemId,
        positionMs,
        durationMs,
        progress,
      });

      // 3. Sincronizar en Supabase (si hay conexión)
      try {
        const session = (await supabase.auth.getSession())?.data?.session;
        if (session?.user?.id) {
          await supabase.from('user_media_state').upsert(
            {
              user_id: session.user.id,
              media_item_id: mediaItemId,
              last_position_ms: Math.round(positionMs),
              playback_progress: progress,
              last_watched_at: now,
              updated_at: now,
            },
            { onConflict: 'user_id, media_item_id' }
          );
        }
      } catch {
        // Encolar offline
      }
    } catch (err) {
      console.log('Error guardando progreso de vídeo:', err);
    }
  },

  /**
   * Obtiene la fuente de reproducción segura mediante la RPC get_media_playback_info
   */
  async getPlaybackSource(mediaItemId) {
    await ensureAuthenticatedSession();
    const { data, error } = await supabase.rpc('get_media_playback_info', {
      p_media_item_id: mediaItemId,
    });

    if (error) throw new Error(error.message || 'Error al obtener fuente de reproducción de vídeo');
    return data;
  },
};

export default videoService;

