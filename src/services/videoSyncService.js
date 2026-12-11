// src/services/videoSyncService.js
// Orquestador de sincronización de Películas y Series (Zenda Blueprint)

import { supabase, ensureAuthenticatedSession } from '../lib/supabase';
import { getDbConnection, insertTables } from '../database/db';
import { eventBus, EVENTS } from '../utils/eventBus';

export const videoSyncService = {
  /**
   * Sincroniza las películas escaneadas en Supabase (RPC) y SQLite local
   */
  async syncMoviesToDatabase(libraryId, driveConnectionId, moviesList, onProgress = () => {}) {
    if (!moviesList || moviesList.length === 0) return { inserted: 0, errors: 0 };

    await ensureAuthenticatedSession();
    const db = await getDbConnection();

    let insertedCount = 0;
    let errorCount = 0;
    const localMoviesBatch = [];
    const total = moviesList.length;

    onProgress({ current: 0, total, percent: 0, message: 'Guardando películas...' });

    for (let i = 0; i < total; i++) {
      const movie = moviesList[i];
      try {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('upsert_scanned_movie', {
          p_library_id: libraryId,
          p_drive_connection_id: driveConnectionId,
          p_drive_file_id: movie.driveFileId,
          p_drive_parent_id: movie.folderId || null,
          p_file_name: movie.fileName,
          p_mime_type: movie.mimeType || 'video/mp4',
          p_size_bytes: movie.fileSize || 0,
          p_title: movie.title,
          p_release_year: movie.releaseYear || null,
          p_overview: null,
          p_poster_url: movie.posterUrl || null,
          p_backdrop_url: null,
          p_duration_minutes: null,
        });

        const mediaItemId = rpcRes?.media_item_id || `local-mov-${Date.now()}-${i}`;

        if (rpcErr) {
          console.log(`Error RPC película ${movie.title}:`, rpcErr.message);
          errorCount++;
        } else {
          insertedCount++;
        }

        localMoviesBatch.push({
          id: mediaItemId,
          library_id: libraryId,
          title: movie.title,
          release_year: movie.releaseYear || null,
          duration_minutes: null,
          overview: null,
          poster_path: movie.posterUrl || null,
          backdrop_path: null,
          drive_file_id: movie.driveFileId,
          last_position_ms: 0,
          playback_progress: 0.0,
          is_favorite: 0,
          updated_at: new Date().toISOString(),
        });
      } catch (err) {
        console.log(`Excepción guardando película ${movie.title}:`, err);
        errorCount++;
      }

      const percent = Math.round(((i + 1) / total) * 100);
      onProgress({
        current: i + 1,
        total,
        percent,
        message: `Guardando: ${movie.title} (${i + 1}/${total})`,
      });
    }

    // Guardado dual en SQLite local
    if (localMoviesBatch.length > 0) {
      try {
        await insertTables(db, 'local_movies', localMoviesBatch);
      } catch (e) {
        console.log('Error insertando películas en SQLite local:', e);
      }
    }

    eventBus.emit(EVENTS.SYNC_COMPLETED, { type: 'movies', inserted: insertedCount, errors: errorCount });
    return { inserted: insertedCount, errors: errorCount };
  },

  /**
   * Sincroniza las series, temporadas y episodios escaneados en Supabase y SQLite local
   */
  async syncSeriesToDatabase(libraryId, driveConnectionId, seriesList, onProgress = () => {}) {
    if (!seriesList || seriesList.length === 0) return { inserted: 0, errors: 0 };

    await ensureAuthenticatedSession();
    const db = await getDbConnection();

    let insertedCount = 0;
    let errorCount = 0;

    const localSeriesBatch = [];
    const localSeasonsBatch = [];
    const localEpisodesBatch = [];

    const totalSeries = seriesList.length;
    onProgress({ current: 0, total: totalSeries, percent: 0, message: 'Guardando series...' });

    for (let sIdx = 0; sIdx < totalSeries; sIdx++) {
      const series = seriesList[sIdx];
      const seriesId = `series-${Date.now()}-${sIdx}`;

      localSeriesBatch.push({
        id: seriesId,
        library_id: libraryId,
        title: series.title,
        first_air_year: null,
        total_seasons: series.totalSeasons || 1,
        overview: null,
        poster_path: series.posterUrl || null,
        backdrop_path: null,
        is_favorite: 0,
        updated_at: new Date().toISOString(),
      });

      for (const season of series.seasons || []) {
        const seasonId = `season-${seriesId}-${season.seasonNumber}`;

        localSeasonsBatch.push({
          id: seasonId,
          series_id: seriesId,
          library_id: libraryId,
          season_number: season.seasonNumber,
          title: season.title || `Temporada ${season.seasonNumber}`,
          poster_path: season.posterUrl || series.posterUrl || null,
          updated_at: new Date().toISOString(),
        });

        for (const episode of season.episodes || []) {
          try {
            const { data: rpcRes, error: rpcErr } = await supabase.rpc('upsert_scanned_series_episode', {
              p_library_id: libraryId,
              p_drive_connection_id: driveConnectionId,
              p_drive_file_id: episode.driveFileId,
              p_drive_parent_id: season.folderId || null,
              p_file_name: episode.fileName,
              p_mime_type: episode.mimeType || 'video/mp4',
              p_size_bytes: episode.fileSize || 0,
              p_series_title: series.title,
              p_series_overview: null,
              p_series_poster: series.posterUrl || null,
              p_season_number: season.seasonNumber,
              p_episode_number: episode.episodeNumber,
              p_episode_title: episode.title,
              p_episode_overview: null,
              p_still_url: episode.stillUrl || null,
              p_duration_minutes: null,
            });

            const episodeId = rpcRes?.episode_id || `ep-${Date.now()}-${episode.episodeNumber}`;

            if (rpcErr) {
              console.log(`Error RPC episodio ${episode.title}:`, rpcErr.message);
              errorCount++;
            } else {
              insertedCount++;
            }

            localEpisodesBatch.push({
              id: episodeId,
              season_id: seasonId,
              series_id: seriesId,
              library_id: libraryId,
              title: episode.title,
              episode_number: episode.episodeNumber,
              season_number: season.seasonNumber,
              duration_minutes: null,
              overview: null,
              still_path: episode.stillUrl || null,
              drive_file_id: episode.driveFileId,
              last_position_ms: 0,
              playback_progress: 0.0,
              updated_at: new Date().toISOString(),
            });
          } catch (err) {
            console.log(`Excepción guardando episodio ${episode.title}:`, err);
            errorCount++;
          }
        }
      }

      const percent = Math.round(((sIdx + 1) / totalSeries) * 100);
      onProgress({
        current: sIdx + 1,
        total: totalSeries,
        percent,
        message: `Guardando serie: ${series.title} (${sIdx + 1}/${totalSeries})`,
      });
    }

    // Inserción dual en SQLite local
    try {
      if (localSeriesBatch.length > 0) {
        await insertTables(db, 'local_series', localSeriesBatch);
      }
      if (localSeasonsBatch.length > 0) {
        await insertTables(db, 'local_seasons', localSeasonsBatch);
      }
      if (localEpisodesBatch.length > 0) {
        await insertTables(db, 'local_episodes', localEpisodesBatch);
      }
    } catch (e) {
      console.log('Error guardando series en SQLite local:', e);
    }

    eventBus.emit(EVENTS.SYNC_COMPLETED, { type: 'series', inserted: insertedCount, errors: errorCount });
    return { inserted: insertedCount, errors: errorCount };
  },
};

export default videoSyncService;

