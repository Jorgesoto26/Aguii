// src/services/musicService.js
// Servicio oficial de Catálogo Musical (Offline-First Zenda + Supabase RPC)

import { supabase, ensureAuthenticatedSession } from '../lib/supabase';
import { getDbConnection, getData, insertTables } from '../database/db';
import { eventBus, EVENTS } from '../utils/eventBus';

export const musicService = {
  /**
   * Obtiene la lista de artistas (Offline-first: primero SQLite local, fallback a Supabase)
   */
  async getArtists(libraryId, forceRefresh = false) {
    const db = await getDbConnection();

    if (!forceRefresh) {
      const local = await getData(
        db,
        'SELECT * FROM local_artists WHERE library_id = ? ORDER BY name ASC',
        [libraryId]
      );
      if (local && local.length > 0) return local;
    }

    try {
      await ensureAuthenticatedSession();
      const { data, error } = await supabase
        .from('artists')
        .select('*')
        .eq('library_id', libraryId)
        .order('name', { ascending: true });

      if (error) throw error;

      if (data && data.length > 0) {
        // Guardar espejo local en SQLite
        const batch = data.map(item => ({
          id: item.id,
          library_id: item.library_id,
          name: item.name,
          sort_name: item.sort_name || null,
          image_path: item.image_path || null,
          updated_at: item.updated_at || new Date().toISOString(),
        }));
        await insertTables(db, 'local_artists', batch);
      }

      return data || [];
    } catch (err) {
      console.log('musicService.getArtists error:', err);
      // Fallback a lo que tengamos en local
      return getData(
        db,
        'SELECT * FROM local_artists WHERE library_id = ? ORDER BY name ASC',
        [libraryId]
      );
    }
  },

  /**
   * Obtiene los álbumes de la biblioteca o filtrados por artista
   */
  async getAlbums(libraryId, artistId = null, forceRefresh = false) {
    const db = await getDbConnection();

    if (!forceRefresh) {
      let query = 'SELECT * FROM local_albums WHERE library_id = ?';
      const params = [libraryId];
      if (artistId) {
        query += ' AND artist_id = ?';
        params.push(artistId);
      }
      query += ' ORDER BY release_year DESC, title ASC';

      const local = await getData(db, query, params);
      if (local && local.length > 0) return local;
    }

    try {
      await ensureAuthenticatedSession();
      let query = supabase
        .from('albums')
        .select('*')
        .eq('library_id', libraryId)
        .order('release_year', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      if (data && data.length > 0) {
        const batch = data.map(item => ({
          id: item.id,
          library_id: item.library_id,
          title: item.title,
          artist_id: null,
          artist_name: null,
          release_year: item.release_year || null,
          cover_path: item.cover_path || null,
          updated_at: item.updated_at || new Date().toISOString(),
        }));
        await insertTables(db, 'local_albums', batch);
      }

      return data || [];
    } catch (err) {
      console.log('musicService.getAlbums error:', err);
      return [];
    }
  },

  /**
   * Obtiene pistas de un álbum o las más recientes de la biblioteca
   */
  async getTracks(libraryId, albumId = null, limit = 50) {
    const db = await getDbConnection();

    let query = 'SELECT * FROM local_tracks WHERE library_id = ?';
    const params = [libraryId];

    if (albumId) {
      query += ' AND album_id = ? ORDER BY disc_number ASC, track_number ASC';
      params.push(albumId);
    } else {
      query += ' ORDER BY last_played_at DESC, title ASC LIMIT ?';
      params.push(limit);
    }

    const localTracks = await getData(db, query, params);
    if (localTracks && localTracks.length > 0) return localTracks;

    // Si no hay en local, consultar a Supabase
    try {
      await ensureAuthenticatedSession();
      const { data, error } = await supabase
        .from('media_items')
        .select(`
          id, library_id, title, release_year, duration_ms, artwork_path,
          tracks ( explicit, bpm ),
          track_artists ( artist_id, artists ( name ) ),
          album_tracks ( album_id, disc_number, track_number, albums ( title, cover_path ) )
        `)
        .eq('library_id', libraryId)
        .eq('kind', 'track')
        .limit(limit);

      if (error) throw error;

      return (data || []).map(item => ({
        id: item.id,
        library_id: item.library_id,
        title: item.title,
        artist_name: item.track_artists?.[0]?.artists?.name || 'Artista Desconocido',
        album_id: item.album_tracks?.[0]?.album_id || null,
        album_title: item.album_tracks?.[0]?.albums?.title || 'Álbum Desconocido',
        cover_path: item.artwork_path || item.album_tracks?.[0]?.albums?.cover_path || null,
        duration_ms: item.duration_ms || 0,
        track_number: item.album_tracks?.[0]?.track_number || 1,
        disc_number: item.album_tracks?.[0]?.disc_number || 1,
      }));
    } catch (err) {
      console.log('musicService.getTracks error:', err);
      return [];
    }
  },

  /**
   * Obtiene la fuente de reproducción segura mediante la RPC get_media_playback_info (ADR-004)
   * Valida en PostgreSQL que el usuario tenga membresía antes de entregar el drive_file_id
   */
  async getPlaybackSource(mediaItemId) {
    await ensureAuthenticatedSession();
    const { data, error } = await supabase.rpc('get_media_playback_info', {
      p_media_item_id: mediaItemId,
    });

    if (error) throw new Error(error.message || 'Error al obtener fuente de reproducción');
    return data;
  },

  /**
   * Búsqueda en catálogo (Full-Text Search en PostgreSQL)
   */
  async search(libraryId, queryText) {
    if (!queryText || queryText.trim().length === 0) return { tracks: [], artists: [], albums: [] };

    const clean = queryText.trim();
    const db = await getDbConnection();

    // Búsqueda rápida offline en SQLite local
    const localTracks = await getData(
      db,
      'SELECT * FROM local_tracks WHERE library_id = ? AND (title LIKE ? OR artist_name LIKE ? OR album_title LIKE ?) LIMIT 25',
      [libraryId, `%${clean}%`, `%${clean}%`, `%${clean}%`]
    );

    const localArtists = await getData(
      db,
      'SELECT * FROM local_artists WHERE library_id = ? AND name LIKE ? LIMIT 10',
      [libraryId, `%${clean}%`]
    );

    const localAlbums = await getData(
      db,
      'SELECT * FROM local_albums WHERE library_id = ? AND title LIKE ? LIMIT 10',
      [libraryId, `%${clean}%`]
    );

    return {
      tracks: localTracks,
      artists: localArtists,
      albums: localAlbums,
    };
  },

  /**
   * Marca o desmarca una canción como favorita (Dual Storage Zenda)
   */
  async toggleFavorite(libraryId, mediaItemId, currentFavoriteState) {
    const newState = !currentFavoriteState;
    const db = await getDbConnection();

    // 1. Optimistic UI en SQLite local
    await db.executeSql(
      'UPDATE local_tracks SET is_favorite = ? WHERE id = ?',
      [newState ? 1 : 0, mediaItemId]
    );

    // 2. Notificar inmediatamente por el eventBus
    eventBus.emit(EVENTS.FAVORITE_TOGGLED, { mediaItemId, isFavorite: newState });

    // 3. Sincronizar en Supabase (o encolar si no hay conexión)
    try {
      await ensureAuthenticatedSession();
      const session = (await supabase.auth.getSession()).data.session;
      await supabase.from('user_media_state').upsert(
        {
          library_id: libraryId,
          user_id: session.user.id,
          media_item_id: mediaItemId,
          is_favorite: newState,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id, media_item_id' }
      );
    } catch {
      // Encolar offline en local_sync_queue
      await db.executeSql(
        `INSERT INTO local_sync_queue (id, event_type, payload, status, created_at)
         VALUES (?, 'FAVORITE_TOGGLED', ?, 'pendiente', ?)`,
        [
          Date.now().toString(),
          JSON.stringify({ library_id: libraryId, media_item_id: mediaItemId, is_favorite: newState }),
          new Date().toISOString(),
        ]
      );
    }

    return newState;
  },
};

export default musicService;

