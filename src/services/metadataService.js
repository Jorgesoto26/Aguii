// src/services/metadataService.js
// Servicio de obtención y enriquecimiento de carátulas desde fuentes públicas abiertas (ADR-005)

const MUSICBRAINZ_API = 'https://musicbrainz.org/ws/2';
const COVERART_API = 'https://coverartarchive.org';

// Caché en memoria para evitar consultas repetidas durante el escaneo
const artworkCache = new Map();

export const metadataService = {
  /**
   * Busca la carátula oficial de un álbum en Cover Art Archive / MusicBrainz
   * @param {string} artistName
   * @param {string} albumTitle
   * @returns {Promise<string|null>} URL de la carátula o null
   */
  async getAlbumCoverUrl(artistName, albumTitle) {
    if (!albumTitle || albumTitle.toLowerCase().includes('desconocido')) {
      return null;
    }

    const cacheKey = `${artistName || ''}:::${albumTitle}`.toLowerCase();
    if (artworkCache.has(cacheKey)) {
      return artworkCache.get(cacheKey);
    }

    try {
      // 1. Consultar MusicBrainz Release Group por artista y álbum
      const query = encodeURIComponent(`release:${albumTitle} AND artist:${artistName || ''}`);
      const mbUrl = `${MUSICBRAINZ_API}/release?query=${query}&limit=1&fmt=json`;

      const response = await fetch(mbUrl, {
        headers: {
          'User-Agent': 'AguiiApp/0.0.1 ( contacto@aguii.app )',
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        artworkCache.set(cacheKey, null);
        return null;
      }

      const data = await response.json();
      const release = data.releases?.[0];

      if (!release || !release.id) {
        artworkCache.set(cacheKey, null);
        return null;
      }

      // 2. Intentar obtener la portada directa de Cover Art Archive
      const caaUrl = `${COVERART_API}/release/${release.id}/front-500`;
      const caaCheck = await fetch(caaUrl, { method: 'HEAD' });

      if (caaCheck.ok) {
        artworkCache.set(cacheKey, caaUrl);
        return caaUrl;
      }

      artworkCache.set(cacheKey, null);
      return null;
    } catch (error) {
      // Fallo de red o timeout; no interrumpir el flujo de escaneo
      artworkCache.set(cacheKey, null);
      return null;
    }
  },

  /**
   * Limpia la caché temporal de carátulas
   */
  clearCache() {
    artworkCache.clear();
  },
};

export default metadataService;

