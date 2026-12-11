// src/services/radioService.js
// Servicio híbrido completo para Emisoras de Radio Colombianas (Curadas + Radio Browser API + Departamentos + Metadatos)

import AsyncStorage from '@react-native-async-storage/async-storage';
import { playerService } from './playerService';
import {
  COLOMBIA_DEPARTMENTS,
  TOP_COLOMBIAN_STATIONS,
  classifyStationDepartment,
  isOnlineOnlyStation,
} from './colombiaRadioData';

export { COLOMBIA_DEPARTMENTS, TOP_COLOMBIAN_STATIONS };

const FAVORITES_STORAGE_KEY = '@aguii_favorite_radios';
const CO_STATIONS_CACHE_KEY = '@aguii_radio_co_cache_v5';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

// Servidores espejo oficiales de Radio Browser con balanceo de carga
const RADIO_API_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

// Cache en memoria para carátulas de canciones (evita repetir peticiones a iTunes)
const artworkCache = new Map();

export const GENRE_CATEGORIES = [
  { id: 'all', label: '🔥 Destacadas' },
  { id: 'departments', label: '🗺️ Locales' },
  { id: 'am', label: '📻 Emisoras AM' },
  { id: 'internet', label: '🌐 Internet' },
  { id: 'favorites', label: '❤️ Favoritas' },
  { id: 'salsa', label: '🌴 Salsa & Tropical' },
  { id: 'vallenato', label: '🪗 Vallenato' },
  { id: 'urban', label: '🎧 Urbana & Juvenil' },
  { id: 'news', label: '🎙️ Noticias & Opinión' },
  { id: 'popular', label: '🤠 Popular & Despecho' },
  { id: 'rock', label: '🎸 Rock & Alternativa' },
  { id: 'romantic', label: '💖 Pop & Romántica' },
];

/**
 * Convierte favicons .ico en PNG nítidos de 128px y limpia URLs inseguras/rotas
 */
function normalizeStationLogo(faviconUrl, homepageUrl, stationName = 'Radio') {
  const candidate = (faviconUrl || '').trim();
  const avatarFallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    stationName
  )}&background=FF5E57&color=fff&size=256&format=png&bold=true`;

  if (!candidate) {
    return avatarFallback;
  }

  const lowerName = (stationName || '').toLowerCase();
  if (lowerName.includes('besame') || lowerName.includes('bésame')) {
    return 'https://emisorascolombianas.online/logos/besame.png';
  }

  // Evitar .ico o favicons diminutos (16x16, 32x32) usando avatar PNG de alta resolución
  if (/\.ico(\?|$)/i.test(candidate) || /16x16|32x32|48x48/i.test(candidate)) {
    return avatarFallback;
  }

  // Forzar HTTPS si es posible para evitar bloqueos de cleartext en Android
  if (candidate.startsWith('http://')) {
    return candidate.replace('http://', 'https://');
  }

  return candidate;
}

const DEPT_BY_ID = Object.fromEntries(
  COLOMBIA_DEPARTMENTS.map(d => [d.id, d])
);

function enrichStationIndex(station) {
  const deptId = station.department || classifyStationDepartment(station);
  const dept = DEPT_BY_ID[deptId];
  const online = isOnlineOnlyStation(station);
  const searchParts = [
    station.name || '',
    station.dial || '',
    station.city || '',
    station.state || '',
    station.genre || '',
    dept ? `${dept.name} ${dept.capital}` : '',
    Array.isArray(station.tags) ? station.tags.join(' ') : '',
  ];

  return {
    ...station,
    department: deptId,
    isOnlineOnly: online,
    _searchText: searchParts.join(' ').toLowerCase(),
  };
}

export const radioService = {
  /**
   * Obtiene el catálogo completo de Colombia (Curadas + hasta 1000 emisoras de Radio Browser con caché local)
   */
  async getAllStations(forceRefresh = false) {
    try {
      if (!forceRefresh) {
        const cachedRaw = await AsyncStorage.getItem(CO_STATIONS_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (
            cached?.timestamp &&
            Date.now() - cached.timestamp < CACHE_TTL_MS &&
            Array.isArray(cached.stations) &&
            cached.stations.length > 0
          ) {
            return this.mergeWithCurated(cached.stations);
          }
        }
      }

      const apiStations = await this.fetchFromApi(
        '/json/stations/bycountrycodeexact/CO?limit=5000&hidebroken=true&order=votes&reverse=true'
      );
      const formattedApi = this.formatApiStations(apiStations);

      if (formattedApi.length > 0) {
        await AsyncStorage.setItem(
          CO_STATIONS_CACHE_KEY,
          JSON.stringify({
            timestamp: Date.now(),
            stations: formattedApi,
          })
        );
      }

      return this.mergeWithCurated(formattedApi);
    } catch {
      return TOP_COLOMBIAN_STATIONS.map(enrichStationIndex);
    }
  },

  /**
   * Compatibilidad con llamadas existentes
   */
  async getInitialStations(forceRefresh = false) {
    return this.getAllStations(forceRefresh);
  },

  /**
   * Combina emisoras curadas con las de la API sin duplicados
   */
  mergeWithCurated(apiStations = []) {
    const seenKeys = new Set(
      TOP_COLOMBIAN_STATIONS.map(s => s.name.toLowerCase().replace(/[^a-z0-9]/g, ''))
    );

    const uniqueApi = apiStations.filter(st => {
      const key = (st.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!key || seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    return [...TOP_COLOMBIAN_STATIONS, ...uniqueApi].map(enrichStationIndex);
  },

  /**
   * Devuelve los 33 departamentos con el conteo real de emisoras disponibles
   */
  getDepartmentsWithCounts(stations = []) {
    const counts = {};
    for (const st of stations) {
      const deptId = st.department || classifyStationDepartment(st);
      counts[deptId] = (counts[deptId] || 0) + 1;
    }

    return COLOMBIA_DEPARTMENTS.map(dept => ({
      ...dept,
      count: counts[dept.id] || 0,
    }));
  },

  /**
   * Filtra emisoras por departamento colombiano
   */
  filterByDepartment(stations = [], departmentId) {
    if (!departmentId) return stations;
    return stations.filter(
      st => (st.department || classifyStationDepartment(st)) === departmentId
    );
  },

  /**
   * Filtra emisoras puramente de Internet / Online
   */
  filterInternetStations(stations = []) {
    return stations.filter(st => isOnlineOnlyStation(st));
  },

  /**
   * Busca emisoras en todo el catálogo colombiano (curadas + API local + consulta remota si es necesario)
   */
  async searchStations(query, allStations = null) {
    const baseList = allStations && allStations.length > 0
      ? allStations
      : await this.getAllStations();

    if (!query || !query.trim()) {
      return baseList;
    }

    const cleanQuery = query.trim().toLowerCase();

    // Resolver si el usuario buscó un departamento o capital (ej. "Manizales" -> también incluir Caldas)
    const matchingDeptIds = COLOMBIA_DEPARTMENTS.filter(
      d =>
        d.name.toLowerCase().includes(cleanQuery) ||
        d.capital.toLowerCase().includes(cleanQuery) ||
        d.keywords.some(kw => kw.includes(cleanQuery) || cleanQuery.includes(kw))
    ).map(d => d.id);

    const localMatches = baseList.filter(s => {
      const deptId = s.department || classifyStationDepartment(s);
      return (
        (s.name && s.name.toLowerCase().includes(cleanQuery)) ||
        (s.dial && s.dial.toLowerCase().includes(cleanQuery)) ||
        (s.city && s.city.toLowerCase().includes(cleanQuery)) ||
        (s.state && s.state.toLowerCase().includes(cleanQuery)) ||
        (s.genre && s.genre.toLowerCase().includes(cleanQuery)) ||
        (Array.isArray(s.tags) && s.tags.some(t => t.toLowerCase().includes(cleanQuery))) ||
        matchingDeptIds.includes(deptId)
      );
    });

    // Si ya hay suficientes coincidencias en el catálogo completo, devolverlas de inmediato
    if (localMatches.length >= 10) {
      return localMatches;
    }

    // Complementar con búsqueda en vivo en Radio Browser API
    try {
      const url = `/json/stations/byname/${encodeURIComponent(cleanQuery)}?countrycode=CO&limit=40&hidebroken=true`;
      const apiResults = await this.fetchFromApi(url);
      const formatted = this.formatApiStations(apiResults);

      const seen = new Set(localMatches.map(m => m.name.toLowerCase()));
      const uniqueApi = formatted.filter(st => !seen.has(st.name.toLowerCase()));

      return [...localMatches, ...uniqueApi];
    } catch {
      return localMatches;
    }
  },

  /**
   * Filtra emisoras por categoría de género o favoritas
   */
  filterByGenre(stations, genreId) {
    if (genreId === 'all' || genreId === 'departments') return stations;

    if (genreId === 'internet') {
      return this.filterInternetStations(stations);
    }

    if (genreId === 'am') {
      return stations.filter(s => {
        const dial = (s.dial || '').toLowerCase();
        const name = (s.name || '').toLowerCase();
        const tags = (s.tags || []).map(t => t.toLowerCase());
        return (
          /\bam\b/.test(dial) ||
          /\bam\b/.test(name) ||
          tags.includes('am')
        );
      });
    }

    if (genreId === 'favorites') {
      return stations.filter(s => s.isFavorite);
    }

    const keywords =
      {
        salsa: ['salsa', 'tropical', 'merengue', 'cumbia'],
        vallenato: ['vallenato', 'acordeon', 'folclor'],
        urban: ['reggaeton', 'urbano', 'urban', 'juvenil', 'hip hop', 'trap', 'crossover'],
        news: ['noticias', 'news', 'opinion', 'deportes', 'talk'],
        popular: ['popular', 'despecho', 'ranchera', 'nortena'],
        rock: ['rock', 'metal', 'alternativa', 'indie', 'punk'],
        romantic: ['romantica', 'baladas', 'pop', 'amor', 'suave'],
      }[genreId] || [];

    return stations.filter(station => {
      const name = (station.name || '').toLowerCase();
      const genre = (station.genre || '').toLowerCase();
      const tags = (station.tags || []).map(t => t.toLowerCase());

      return keywords.some(
        kw => name.includes(kw) || genre.includes(kw) || tags.some(t => t.includes(kw))
      );
    });
  },

  /**
   * Consulta con fallback de servidores espejo de Radio Browser
   */
  async fetchFromApi(endpoint) {
    for (const mirror of RADIO_API_MIRRORS) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        const response = await fetch(`${mirror}${endpoint}`, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'AguiiMediaApp/1.0',
            Accept: 'application/json',
          },
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data)) {
            return data;
          }
        }
      } catch {
        // Intentar siguiente espejo
      }
    }
    return [];
  },

  /**
   * Normaliza los objetos de la API Radio Browser al formato Agüií con departamento y logo nítido
   */
  formatApiStations(rawList) {
    return rawList
      .filter(item => item && (item.url_resolved || item.url))
      .map(item => {
        const stream = item.url_resolved || item.url;
        const tags = (item.tags || '')
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);

        const rawStation = {
          id: `api_${item.stationuuid || item.changeuuid}`,
          name: this.cleanStationName(item.name),
          dial: this.extractDialFromName(item.name) || (item.bitrate ? `${item.bitrate} kbps` : 'Online'),
          city: item.state || 'Colombia',
          state: item.state || '',
          homepage: item.homepage || '',
          genre: tags[0] ? this.capitalize(tags[0]) : 'Radio Colombia',
          tags,
          streamUrl: stream,
          logo: normalizeStationLogo(item.favicon, item.homepage, this.cleanStationName(item.name)),
          votes: item.votes || 0,
          isCurated: false,
        };

        rawStation.department = classifyStationDepartment(rawStation);
        rawStation.isOnlineOnly = isOnlineOnlyStation(rawStation);
        return rawStation;
      });
  },

  /**
   * Extrae frecuencia FM/AM si aparece en el nombre de la emisora
   */
  extractDialFromName(name) {
    if (!name) return null;
    const match = name.match(/\b(\d{2,4}(?:\.\d)?\s*(?:FM|AM))\b/i);
    return match ? match[1].toUpperCase() : null;
  },

  /**
   * Limpia nombres muy largos o con metadatos entre paréntesis
   */
  cleanStationName(rawName) {
    if (!rawName) return 'Emisora Colombiana';
    let cleaned = rawName.split('(')[0].trim();
    if (cleaned.length < 3) cleaned = rawName.trim();
    return cleaned;
  },

  capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  },

  /**
   * Busca carátula de alta resolución en iTunes Search API cuando la emisora envía artista + canción
   */
  async fetchSongArtwork(artist, title) {
    const query = [artist, title].filter(Boolean).join(' ').trim();
    if (!query || query.length < 4) return null;

    const cacheKey = query.toLowerCase();
    if (artworkCache.has(cacheKey)) {
      return artworkCache.get(cacheKey);
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=1`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) return null;
      const json = await res.json();
      const art100 = json?.results?.[0]?.artworkUrl100;
      const highRes = art100 ? art100.replace('100x100bb', '600x600bb') : null;
      artworkCache.set(cacheKey, highRes);
      return highRes;
    } catch {
      return null;
    }
  },

  /**
   * Gestión local de Favoritos con AsyncStorage
   */
  async getFavoriteIds() {
    try {
      const data = await AsyncStorage.getItem(FAVORITES_STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  async toggleFavorite(stationId) {
    try {
      const favs = await this.getFavoriteIds();
      let updated;
      if (favs.includes(stationId)) {
        updated = favs.filter(id => id !== stationId);
      } else {
        updated = [...favs, stationId];
      }
      await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      return [];
    }
  },

  /**
   * Inicia la reproducción en vivo de la emisora en Agüií TrackPlayer
   */
  async playStation(station) {
    const fallbackArtwork = `https://ui-avatars.com/api/?name=${encodeURIComponent(
      station.name || 'Radio'
    )}&background=FF5E57&color=fff&size=256&format=png&bold=true`;

    const radioTrack = {
      id: `radio_${station.id}`,
      url: station.streamUrl,
      title: station.name,
      artist: `${station.city || 'Colombia'} • ${station.dial || 'En Vivo'} 🔴`,
      album: station.genre || 'Emisora en Vivo',
      artwork: station.logo || fallbackArtwork,
      duration: 0,
      isLive: true,
      rawItem: {
        ...station,
        isRadio: true,
      },
    };

    await playerService.playTrack(radioTrack, [radioTrack]);
  },
};

export default radioService;
