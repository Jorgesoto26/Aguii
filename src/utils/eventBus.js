// src/utils/eventBus.js
// Bus de eventos reactivo en memoria para comunicación desacoplada (Zenda Blueprint)

export const EVENTS = {
  // Autenticación y Perfil
  AUTH_STATE_CHANGED: 'AUTH_STATE_CHANGED',
  PROFILE_UPDATED: 'PROFILE_UPDATED',
  LIBRARY_CHANGED: 'LIBRARY_CHANGED',

  // Reproductor y Medios
  TRACK_CHANGED: 'TRACK_CHANGED',
  PLAYBACK_STATE_CHANGED: 'PLAYBACK_STATE_CHANGED',
  PLAYBACK_PROGRESS: 'PLAYBACK_PROGRESS',
  QUEUE_UPDATED: 'QUEUE_UPDATED',
  RADIO_METADATA_UPDATED: 'RADIO_METADATA_UPDATED',

  // Catálogo y Colecciones
  FAVORITE_TOGGLED: 'FAVORITE_TOGGLED',
  PLAYLIST_UPDATED: 'PLAYLIST_UPDATED',

  // Sincronización e Ingesta de Drive
  SYNC_STARTED: 'SYNC_STARTED',
  SYNC_COMPLETED: 'SYNC_COMPLETED',
  DRIVE_SCAN_PROGRESS: 'DRIVE_SCAN_PROGRESS',
};

class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  /**
   * Suscribe una función callback a un evento específico.
   * Retorna una función para desuscribirse limpiamente en el return de useEffect.
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => this.off(event, callback);
  }

  /**
   * Desuscribe un callback de un evento.
   */
  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  /**
   * Emite un evento hacia todos los escuchas registrados.
   */
  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error en listener de eventBus [${event}]:`, error);
        }
      });
    }
  }

  /**
   * Limpia todos los escuchas (útil al cerrar sesión).
   */
  clear() {
    this.listeners.clear();
  }
}

export const eventBus = new EventBus();
export default eventBus;

