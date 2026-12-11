// src/services/mediaSyncService.js
// Servicio orquestador de ingesta, sincronización y enriquecimiento hacia Supabase y SQLite (Zenda Blueprint)

import { supabase, ensureAuthenticatedSession } from '../lib/supabase';
import { getDbConnection, insertTables } from '../database/db';
import { metadataService } from './metadataService';
import { eventBus, EVENTS } from '../utils/eventBus';

export const mediaSyncService = {
  /**
   * Registra o actualiza la conexión de Drive en la biblioteca
   */
  async registerDriveConnection(libraryId, rootFolderId, rootFolderName, email) {
    try {
      await ensureAuthenticatedSession();
      const session = (await supabase.auth.getSession())?.data?.session;

      if (session?.user?.id) {
        const { data, error } = await supabase
          .from('drive_connections')
          .upsert(
            {
              library_id: libraryId,
              provider: 'google_drive',
              google_account_email: email,
              root_folder_id: rootFolderId,
              root_folder_name: rootFolderName,
              status: 'connected',
              connected_by: session.user.id,
              last_validated_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'library_id, root_folder_id' }
          )
          .select()
          .single();

        if (!error && data) return data;
      }
    } catch (e) {
      console.log('registerDriveConnection fallback local:', e?.message);
    }

    // Fallback local para desarrollo u offline
    return {
      id: `local-conn-${Date.now()}`,
      library_id: libraryId,
      root_folder_id: rootFolderId,
      root_folder_name: rootFolderName,
      status: 'connected',
    };
  },

  /**
   * Procesa la lista de canciones escaneadas de Drive y las inserta en Supabase y SQLite
   */
  async syncTracksToDatabase(libraryId, driveConnectionId, tracksList, onProgress = () => {}) {
    if (!tracksList || tracksList.length === 0) return { inserted: 0, errors: 0 };

    await ensureAuthenticatedSession();
    const db = await getDbConnection();

    let insertedCount = 0;
    let errorCount = 0;
    const albumCoverMap = new Map();

    const total = tracksList.length;
    onProgress({ current: 0, total, percent: 0, message: 'Iniciando guardado en catálogo...' });

    // Preparar arrays locales para guardado en lote en SQLite
    const localTracksBatch = [];
    const localArtistsMap = new Map();
    const localAlbumsMap = new Map();

    for (let i = 0; i < total; i++) {
      const track = tracksList[i];

      try {
        // 1. Obtener o consultar carátula para el álbum (con caché en memoria)
        const albumKey = `${track.artistName}:::${track.albumTitle}`.toLowerCase();
        let artworkUrl = albumCoverMap.get(albumKey);

        if (artworkUrl === undefined) {
          artworkUrl = await metadataService.getAlbumCoverUrl(track.artistName, track.albumTitle);
          albumCoverMap.set(albumKey, artworkUrl || null);
        }

        let mediaItemId = null;
        let artistId = null;
        let albumId = null;

        // 2. Ejecutar inserción transaccional en PostgreSQL mediante RPC si hay conexión
        try {
          const { data: rpcRes, error: rpcErr } = await supabase.rpc('upsert_scanned_track', {
            p_library_id: libraryId,
            p_drive_connection_id: driveConnectionId,
            p_drive_file_id: track.driveFileId,
            p_drive_parent_id: track.driveParentId,
            p_file_name: track.fileName,
            p_mime_type: track.mimeType,
            p_extension: track.extension,
            p_size_bytes: track.sizeBytes,
            p_artist_name: track.artistName,
            p_album_title: track.albumTitle,
            p_album_year: track.albumYear,
            p_track_title: track.trackTitle,
            p_track_number: track.trackNumber,
            p_disc_number: track.discNumber,
            p_duration_ms: null,
            p_artwork_url: artworkUrl,
          });

          if (!rpcErr && rpcRes) {
            mediaItemId = rpcRes.media_item_id;
            artistId = rpcRes.artist_id;
            albumId = rpcRes.album_id;
          }
        } catch {
          // Modo local/offline
        }

        // Si no se obtuvo de Supabase (modo dev / offline), generar IDs locales deterministas
        if (!mediaItemId) {
          const safeArtist = (track.artistName || 'Desconocido').toLowerCase().replace(/[^a-z0-9]/g, '_');
          const safeAlbum = (track.albumTitle || 'Singles').toLowerCase().replace(/[^a-z0-9]/g, '_');
          artistId = `art-${safeArtist}`;
          albumId = `alb-${safeArtist}_${safeAlbum}`;
          mediaItemId = `med-${track.driveFileId}`;
        }

        insertedCount++;

        // Preparar datos para el espejo en SQLite local
        localTracksBatch.push({
          id: mediaItemId,
          library_id: libraryId,
          title: track.trackTitle,
          artist_id: artistId,
          artist_name: track.artistName,
          album_id: albumId,
          album_title: track.albumTitle,
          cover_path: artworkUrl || null,
          duration_ms: 0,
          track_number: track.trackNumber,
          disc_number: track.discNumber,
          drive_file_id: track.driveFileId,
          is_favorite: 0,
          updated_at: new Date().toISOString(),
        });

        if (!localArtistsMap.has(artistId)) {
          localArtistsMap.set(artistId, {
            id: artistId,
            library_id: libraryId,
            name: track.artistName,
            updated_at: new Date().toISOString(),
          });
        }

        if (!localAlbumsMap.has(albumId)) {
          localAlbumsMap.set(albumId, {
            id: albumId,
            library_id: libraryId,
            title: track.albumTitle,
            artist_id: artistId,
            artist_name: track.artistName,
            release_year: track.albumYear || null,
            cover_path: artworkUrl || null,
            updated_at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.log(`Error procesando pista ${track.fileName}:`, err);
        errorCount++;
      }

      // Actualizar progreso cada 5 canciones o al final
      if (i % 5 === 0 || i === total - 1) {
        const percent = Math.round(((i + 1) / total) * 100);
        onProgress({
          current: i + 1,
          total,
          percent,
          message: `Guardando: ${track.trackTitle} (${i + 1}/${total})`,
        });
      }
    }

    // 3. Guardar lote en SQLite local para disponibilidad offline (Dual Storage Zenda)
    try {
      if (localArtistsMap.size > 0) {
        await insertTables(db, 'local_artists', Array.from(localArtistsMap.values()));
      }
      if (localAlbumsMap.size > 0) {
        await insertTables(db, 'local_albums', Array.from(localAlbumsMap.values()));
      }
      if (localTracksBatch.length > 0) {
        await insertTables(db, 'local_tracks', localTracksBatch);
      }
    } catch (sqliteErr) {
      console.log('Error guardando espejo local en SQLite:', sqliteErr);
    }

    // 4. Actualizar fecha de sincronización en drive_connections
    try {
      await supabase
        .from('drive_connections')
        .update({ last_sync_at: new Date().toISOString() })
        .eq('id', driveConnectionId);
    } catch {}

    eventBus.emit(EVENTS.SYNC_COMPLETED, { inserted: insertedCount, errors: errorCount });
    return { inserted: insertedCount, errors: errorCount };
  },
};

export default mediaSyncService;

