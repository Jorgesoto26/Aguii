// src/utils/sync.js
// Coordinador de sincronización bidireccional y concurrencia en memoria (Zenda Blueprint)

import { eventBus, EVENTS } from './eventBus';
import { supabase, ensureAuthenticatedSession } from '../lib/supabase';
import { getDbConnection, getData, updateData } from '../database/db';

let isSyncing = false;
let hasPendingSync = false;
let activeSyncPromise = null;

export const SyncWithSupabase = async (options = { showNotification: false, callLoading: () => {} }) => {
  const { callLoading = () => {} } = options;

  if (isSyncing) {
    hasPendingSync = true;
    if (activeSyncPromise) {
      try {
        const res = await activeSyncPromise;
        callLoading(res);
        return res;
      } catch {
        callLoading(false);
        return false;
      }
    }
    return false;
  }

  isSyncing = true;
  hasPendingSync = false;
  eventBus.emit(EVENTS.SYNC_STARTED);

  activeSyncPromise = (async () => {
    try {
      // 1. Asegurar sesión activa
      const session = await ensureAuthenticatedSession();
      if (!session) {
        console.log('SyncWithSupabase: Sin sesión autenticada.');
        return false;
      }

      const db = await getDbConnection();

      // 2. Procesar cola de eventos offline pendientes (favoritos, reproducciones guardadas)
      const pendingEvents = await getData(
        db,
        "SELECT * FROM local_sync_queue WHERE status = 'pendiente' ORDER BY created_at ASC LIMIT 50"
      );

      for (const item of pendingEvents) {
        try {
          const payload = JSON.parse(item.payload || '{}');

          if (item.event_type === 'FAVORITE_TOGGLED') {
            await supabase
              .from('user_media_state')
              .upsert({
                library_id: payload.library_id,
                user_id: session.user.id,
                media_item_id: payload.media_item_id,
                is_favorite: payload.is_favorite,
                updated_at: new Date().toISOString(),
              }, { onConflict: 'user_id, media_item_id' });
          } else if (item.event_type === 'PLAYBACK_SESSION') {
            await supabase.rpc('record_playback_event', {
              p_library_id: payload.library_id,
              p_media_item_id: payload.media_item_id,
              p_event_type: payload.event_type || 'completed',
              p_position_ms: payload.position_ms,
              p_listened_ms: payload.listened_ms,
            });
          }

          // Marcar como sincronizado
          await updateData(
            db,
            "UPDATE local_sync_queue SET status = 'sincronizado' WHERE id = ?",
            [item.id]
          );
        } catch (itemErr) {
          console.log(`Error sincronizando evento ${item.id}:`, itemErr);
        }
      }

      // 3. Notificar finalización reactiva
      eventBus.emit(EVENTS.SYNC_COMPLETED);
      callLoading(true);
      return true;
    } catch (error) {
      console.log('SyncWithSupabase error:', error);
      callLoading(false);
      return false;
    } finally {
      isSyncing = false;
      activeSyncPromise = null;
      if (hasPendingSync) {
        hasPendingSync = false;
        SyncWithSupabase({ showNotification: false, callLoading: () => {} });
      }
    }
  })();

  return activeSyncPromise;
};

