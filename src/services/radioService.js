// src/services/radioService.js
// Servicio híbrido multi-fuente para Emisoras de Radio Colombianas
// Fuentes: Catálogo Curado + Radio Browser API + Emisoras de Colombia + API-Colombia

import AsyncStorage from '@react-native-async-storage/async-storage';
import { TrackType } from 'react-native-track-player';
import { playerService } from './playerService';
import {
  COLOMBIA_DEPARTMENTS,
  TOP_COLOMBIAN_STATIONS,
  classifyStationDepartment,
  inferStationCity,
  isOnlineOnlyStation,
  normalizeRadioText,
} from './colombiaRadioData';

export { COLOMBIA_DEPARTMENTS, TOP_COLOMBIAN_STATIONS };

const FAVORITES_STORAGE_KEY = '@aguii_favorite_radios';
const CO_STATIONS_CACHE_KEY = '@aguii_radio_co_cache_v6';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const FAILED_STREAM_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutos
const STREAM_PROBE_TIMEOUT_MS = 7500;
const RADIO_USER_AGENT = 'AguiiMediaApp/1.0';

const RADIO_API_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

const EMISORAS_COLOMBIA_API = 'https://emisorasdecolombia.com/datos/v1/emisoras.json';
const API_COLOMBIA_RADIO_URL = 'https://api-colombia.com/api/v1/Radio';

// Cache en memoria para carátulas y cooldown de streams fallidos
const artworkCache = new Map();
const failedStreamUrls = new Map();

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

const DEPT_BY_ID = Object.fromEntries(
  COLOMBIA_DEPARTMENTS.map(d => [d.id, d])
);

export function markStreamFailed(url) {
  if (!url) return;
  failedStreamUrls.set(String(url), Date.now());
}

export function clearStreamFailed(url) {
  if (!url) return;
  failedStreamUrls.delete(String(url));
}

export function isStreamRecentlyFailed(url) {
  if (!url) return false;
  const failedAt = failedStreamUrls.get(String(url));
  if (!failedAt) return false;
  if (Date.now() - failedAt > FAILED_STREAM_COOLDOWN_MS) {
    failedStreamUrls.delete(String(url));
    return false;
  }
  return true;
}

/**
 * Descarta URLs de imágenes, reproductores HTML embebidos o cadenas vacías
 */
export function isValidStreamCandidate(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  if (
    /\.(png|jpe?g|gif|svg|ico|webp)(\?|$)/i.test(lower) ||
    lower.includes('liveplayer.php') ||
    lower.includes('tunein.com/embed') ||
    /\.html?(\?|$)/i.test(lower)
  ) {
    return false;
  }
  return true;
}

function isFallbackAvatarLogo(logoUrl) {
  return !logoUrl || String(logoUrl).includes('ui-avatars.com');
}

function makeAvatarLogo(stationName) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(
    stationName || 'Radio'
  )}&background=FF5E57&color=fff&size=256&format=png&bold=true`;
}

/**
 * Normaliza favicons y descarta .ico o miniaturas diminutas usando PNG de alta resolución
 */
function normalizeStationLogo(faviconUrl, stationName = 'Radio') {
  const candidate = (faviconUrl || '').trim();
  const avatarFallback = makeAvatarLogo(stationName);

  if (!candidate) {
    return avatarFallback;
  }

  const lowerName = normalizeRadioText(stationName);
  if (lowerName.includes('besame')) {
    return 'https://emisorascolombianas.online/logos/besame.png';
  }

  if (/\.ico(\?|$)/i.test(candidate) || /16x16|32x32|48x48/i.test(candidate)) {
    return avatarFallback;
  }

  if (candidate.startsWith('http://')) {
    return candidate.replace('http://', 'https://');
  }

  return candidate;
}

/**
 * Extrae únicamente frecuencias explícitas FM/AM (nunca confunde bitrates como "128 kbps")
 */
function extractDialKey(dialOrText) {
  const text = normalizeRadioText(dialOrText || '');
  if (!text || text.includes('kbps')) return '';
  const match = text.match(/\b(\d{2,4}(?:\.\d)?)\s*(fm|am)\b/);
  return match ? `${match[1]} ${match[2]}` : '';
}

const GENERIC_RADIO_TOKENS = new Set([
  'radio',
  'stereo',
  'estereo',
  'fm',
  'am',
  'emisora',
  'colombia',
  'online',
  'en',
  'vivo',
]);

/**
 * Construye clave de deduplicación limpia por (nombre base + departamento + dial FM/AM)
 * Evita colapsar nombres locales (ej. "Manizales Stereo" vs "Manzanares Stereo") en tokens genéricos
 */
function buildStationIdentity(station) {
  const deptId = station.department || classifyStationDepartment(station);
  const dept = DEPT_BY_ID[deptId];
  const dialKey = extractDialKey(station.dial) || extractDialKey(station.name);

  let baseName = normalizeRadioText(station.name);
  // Eliminar frecuencias explícitas y decimales FM (87.5 - 108.0) del nombre para comparar
  baseName = baseName
    .replace(/\b\d{2,4}(?:\.\d)?\s*(?:fm|am|mhz|khz)\b/g, ' ')
    .replace(/\b(?:8[7-9]|9\d|10[0-8])\.\d\b/g, ' ');

  const stripIfDistinctive = (current, token) => {
    if (!token || token.length < 3) return current;
    const candidate = current
      .replace(new RegExp(`(?:^|[^a-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`, 'g'), ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const meaningfulWords = candidate
      .split(/\s+/)
      .filter(w => w && !GENERIC_RADIO_TOKENS.has(w));
    return meaningfulWords.length > 0 ? candidate : current;
  };

  if (dept) {
    baseName = stripIfDistinctive(baseName, normalizeRadioText(dept.name));
    baseName = stripIfDistinctive(baseName, normalizeRadioText(dept.capital));
  }
  if (station.city) {
    const cityHead = normalizeRadioText(String(station.city).split(',')[0]);
    if (cityHead && cityHead !== 'colombia') {
      baseName = stripIfDistinctive(baseName, cityHead);
    }
  }

  const strippedWords = baseName
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const cityAndDeptWords = new Set();
  if (dept) {
    normalizeRadioText(dept.name).split(/\s+/).forEach(w => cityAndDeptWords.add(w));
    normalizeRadioText(dept.capital).split(/\s+/).forEach(w => cityAndDeptWords.add(w));
  }
  if (station.city) {
    normalizeRadioText(String(station.city).split(',')[0])
      .split(/\s+/)
      .forEach(w => cityAndDeptWords.add(w));
  }

  const nonGeneric = strippedWords.filter(w => !GENERIC_RADIO_TOKENS.has(w));
  const hasBrandBeyondPlace = nonGeneric.some(w => !cityAndDeptWords.has(w));
  const finalWords = hasBrandBeyondPlace ? nonGeneric : strippedWords;
  const compactKey = finalWords.join('');

  return {
    baseKey: `${compactKey || normalizeRadioText(station.name).replace(/[^a-z0-9]/g, '')}::${deptId}`,
    tokens: finalWords,
    dialKey,
    deptId,
  };
}

function enrichStationIndex(station) {
  const deptId = station.department || classifyStationDepartment(station);
  const dept = DEPT_BY_ID[deptId];
  const city = inferStationCity(station, deptId);
  const online = isOnlineOnlyStation(station);

  const uniqueAlternates = [];
  const seenUrls = new Set();
  const pushUrl = url => {
    if (!isValidStreamCandidate(url)) return;
    const clean = url.trim();
    if (!seenUrls.has(clean)) {
      seenUrls.add(clean);
      uniqueAlternates.push(clean);
    }
  };

  pushUrl(station.streamUrl);
  pushUrl(station.backupStreamUrl);
  if (Array.isArray(station.alternateStreamUrls)) {
    station.alternateStreamUrls.forEach(pushUrl);
  }

  const primaryUrl = uniqueAlternates[0] || station.streamUrl;
  const backupUrl = uniqueAlternates[1] || station.backupStreamUrl || null;
  const extraUrls = uniqueAlternates.slice(2);

  const searchParts = [
    station.name || '',
    station.dial || '',
    city,
    station.state || '',
    station.genre || '',
    dept ? `${dept.name} ${dept.capital}` : '',
    Array.isArray(station.tags) ? station.tags.join(' ') : '',
  ];

  return {
    ...station,
    city,
    department: deptId,
    isOnlineOnly: online,
    streamUrl: primaryUrl,
    backupStreamUrl: backupUrl,
    alternateStreamUrls: extraUrls,
    _searchText: normalizeRadioText(searchParts.join(' ')),
  };
}

/**
 * Limpia códigos técnicos sin destruir ciudades cortas entre paréntesis
 */
function cleanStationNamePreservingCity(rawName) {
  if (!rawName) return 'Emisora Colombiana';
  let cleaned = String(rawName).trim();

  // Quitar sufijos largos de cadenas corporativas después de guión
  cleaned = cleaned.replace(/\s*-\s*(PRISA Radio|Caracol Radio|RCN Radio).*$/i, '').trim();
  // Quitar códigos técnicos de licencia HJxx
  cleaned = cleaned.replace(/\bHJ[A-Z0-9]{1,4}\b/gi, '').replace(/\s{2,}/g, ' ').trim();

  // Eliminar solo paréntesis largos/técnicos (> 22 chars o con MHz/KHz/HD/AAC), conservando ciudades cortas como "(Manizales)"
  cleaned = cleaned
    .replace(/\(([^)]+)\)/g, (full, inner) => {
      const innerClean = inner.trim();
      if (
        innerClean.length > 22 ||
        /\b(mhz|khz|prisa|aac|mp3|hd|stream|hj[a-z0-9]+)\b/i.test(innerClean)
      ) {
        return '';
      }
      return ` (${innerClean})`;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();

  return cleaned.length >= 3 ? cleaned : String(rawName).trim();
}

export const radioService = {
  /**
   * Obtiene el catálogo completo combinando Curadas + Radio Browser + EmisorasDeColombia + API-Colombia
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

      const [rbSettled, ecSettled, acSettled] = await Promise.allSettled([
        this.fetchFromApi(
          '/json/stations/bycountrycodeexact/CO?limit=5000&hidebroken=true&order=votes&reverse=true'
        ),
        this.fetchEmisorasDeColombia(),
        this.fetchApiColombia(),
      ]);

      const rbStations =
        rbSettled.status === 'fulfilled'
          ? this.formatApiStations(rbSettled.value)
          : [];
      const ecStations =
        ecSettled.status === 'fulfilled' ? ecSettled.value : [];
      const acStations =
        acSettled.status === 'fulfilled' ? acSettled.value : [];

      const combinedExternal = [...ecStations, ...acStations, ...rbStations];

      if (combinedExternal.length > 0) {
        await AsyncStorage.setItem(
          CO_STATIONS_CACHE_KEY,
          JSON.stringify({
            timestamp: Date.now(),
            stations: combinedExternal,
          })
        );
      }

      return this.mergeWithCurated(combinedExternal);
    } catch {
      return TOP_COLOMBIAN_STATIONS.map(enrichStationIndex);
    }
  },

  async getInitialStations(forceRefresh = false) {
    return this.getAllStations(forceRefresh);
  },

  /**
   * Fusiona emisoras curadas + fuentes externas sin descartar streams alternativos ni logos mejores
   */
  mergeWithCurated(externalStations = []) {
    const mergedList = [];
    const indexByBaseKey = new Map(); // baseKey -> array of indices in mergedList
    const indexByDeptDial = new Map(); // `${deptId}::${dialKey}` -> array of indices

    const ingestStation = raw => {
      if (!raw || !isValidStreamCandidate(raw.streamUrl)) return;

      const candidateUrls = [
        raw.streamUrl,
        raw.backupStreamUrl,
        ...(Array.isArray(raw.alternateStreamUrls) ? raw.alternateStreamUrls : []),
      ].filter(isValidStreamCandidate);

      if (candidateUrls.length === 0) return;

      const { baseKey, tokens, dialKey, deptId } = buildStationIdentity(raw);
      const existingIndices = indexByBaseKey.get(baseKey) || [];

      let targetIdx = -1;
      for (const idx of existingIndices) {
        const existing = mergedList[idx];
        const existingDialKey =
          extractDialKey(existing.dial) || extractDialKey(existing.name);

        // Fusionar si ambos tienen mismo dial, o si uno trae dial y el otro no dentro del mismo departamento
        if (!dialKey || !existingDialKey || dialKey === existingDialKey) {
          targetIdx = idx;
          break;
        }
      }

      // Segundo pase: mismo departamento + mismo dial FM/AM explícito + token distintivo compartido (ej. "UMFM 101.2 FM" y "UMFM Universidad de Manizales")
      if (targetIdx === -1 && dialKey) {
        const deptDialKey = `${deptId}::${dialKey}`;
        const sameDialIndices = indexByDeptDial.get(deptDialKey) || [];
        for (const idx of sameDialIndices) {
          const existing = mergedList[idx];
          const existingTokens = buildStationIdentity(existing).tokens;
          if (tokens.some(t => t.length >= 3 && existingTokens.includes(t))) {
            targetIdx = idx;
            break;
          }
        }
      }

      if (targetIdx === -1) {
        const entry = {
          ...raw,
          streamUrl: candidateUrls[0],
          backupStreamUrl: candidateUrls[1] || null,
          alternateStreamUrls: candidateUrls.slice(2),
        };
        const newIdx = mergedList.length;
        mergedList.push(entry);
        existingIndices.push(newIdx);
        indexByBaseKey.set(baseKey, existingIndices);
        if (dialKey) {
          const deptDialKey = `${deptId}::${dialKey}`;
          const dialList = indexByDeptDial.get(deptDialKey) || [];
          dialList.push(newIdx);
          indexByDeptDial.set(deptDialKey, dialList);
        }
      } else {
        const existing = mergedList[targetIdx];
        const urlSet = new Set(
          [
            existing.streamUrl,
            existing.backupStreamUrl,
            ...(existing.alternateStreamUrls || []),
          ].filter(isValidStreamCandidate)
        );
        candidateUrls.forEach(u => urlSet.add(u));

        const allUrls = Array.from(urlSet);
        existing.streamUrl = allUrls[0];
        existing.backupStreamUrl = allUrls[1] || null;
        existing.alternateStreamUrls = allUrls.slice(2);

        // Mejorar logo si el existente era fallback de ui-avatars.com
        if (isFallbackAvatarLogo(existing.logo) && !isFallbackAvatarLogo(raw.logo)) {
          existing.logo = raw.logo;
        }

        // Mejorar dial si el existente no tenía frecuencia FM/AM explícita
        if (!extractDialKey(existing.dial) && extractDialKey(raw.dial)) {
          existing.dial = raw.dial;
        }

        // Mejorar ciudad si el existente tenía "Colombia" genérico
        const existingCityNorm = normalizeRadioText(existing.city);
        if (
          (!existing.city || existingCityNorm === 'colombia') &&
          raw.city &&
          normalizeRadioText(raw.city) !== 'colombia'
        ) {
          existing.city = raw.city;
        }
      }
    };

    TOP_COLOMBIAN_STATIONS.forEach(ingestStation);
    externalStations.forEach(ingestStation);

    return mergedList.map(enrichStationIndex);
  },

  /**
   * Fuente 2: Emisoras de Colombia (emisoras.json con proxy HTTPS /escuchar/{slug})
   */
  async fetchEmisorasDeColombia() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(EMISORAS_COLOMBIA_API, {
        signal: controller.signal,
        headers: {
          'User-Agent': RADIO_USER_AGENT,
          Accept: 'application/json',
        },
      });
      clearTimeout(timeoutId);
      if (!response.ok) return [];

      const json = await response.json();
      const rawStations = Array.isArray(json) ? json : json?.stations || [];

      return rawStations
        .filter(item => item && item.listen_url && isValidStreamCandidate(item.listen_url))
        .map(item => {
          const rawName = String(item.name || 'Emisora Colombia').trim();
          const cityRaw = String(item.city || '').trim();
          const genre = String(item.genre || 'Radio Colombia').trim();
          const network = String(item.network || '').trim();
          const dial = item.frequency
            ? String(item.frequency).trim()
            : this.extractDialFromName(rawName) || 'Online';

          const tags = [genre, network, cityRaw].filter(Boolean);
          const preStation = {
            name: rawName,
            city: cityRaw,
            state: cityRaw,
            homepage: item.page_url || '',
            tags,
          };
          const department = classifyStationDepartment(preStation);
          const cleanName = cleanStationNamePreservingCity(rawName);

          return {
            id: `ec_${item.slug || normalizeRadioText(rawName).replace(/\s+/g, '_')}`,
            name: cleanName,
            dial,
            city: inferStationCity(preStation, department),
            state: cityRaw,
            department,
            genre: genre || 'Radio Colombia',
            tags,
            streamUrl: item.listen_url.trim(),
            logo: normalizeStationLogo(item.logo_url, cleanName),
            isCurated: false,
          };
        });
    } catch {
      return [];
    }
  },

  /**
   * Fuente 3: API-Colombia (/api/v1/Radio) filtrando reproductores HTML
   */
  async fetchApiColombia() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(API_COLOMBIA_RADIO_URL, {
        signal: controller.signal,
        headers: {
          'User-Agent': RADIO_USER_AGENT,
          Accept: 'application/json',
        },
      });
      clearTimeout(timeoutId);
      if (!response.ok) return [];

      const list = await response.json();
      if (!Array.isArray(list)) return [];

      return list
        .map(item => {
          const validStreamers = (Array.isArray(item?.streamers) ? item.streamers : [])
            .filter(isValidStreamCandidate)
            // Evitar URLs que son únicamente la web oficial de la emisora sin puerto/ruta de audio
            .filter(u => {
              try {
                const parsed = new URL(u);
                const hasStreamHint =
                  Boolean(parsed.port) ||
                  /stream|listen|live|icecast|shoutcast|pls|m3u|aac|mp3|radio|proxy|livestream-redirect|mdstrm|zeno/i.test(
                    u
                  );
                return hasStreamHint;
              } catch {
                return false;
              }
            });

          if (validStreamers.length === 0) return null;

          const rawName = String(item.name || 'Emisora Colombia').trim();
          const cityName = String(item.city?.name || '').trim();
          const freq = Number(item.frequency);
          const band = String(item.band || '').trim().toUpperCase();
          const dial =
            freq > 0 && (band === 'FM' || band === 'AM')
              ? `${freq} ${band}`
              : this.extractDialFromName(rawName) || 'Online';

          const preStation = {
            name: rawName,
            city: cityName,
            state: cityName,
            homepage: item.url || '',
            tags: [band, cityName].filter(Boolean),
          };
          const department = classifyStationDepartment(preStation);
          const cleanName = cleanStationNamePreservingCity(rawName);

          return {
            id: `ac_${item.id || normalizeRadioText(rawName).replace(/\s+/g, '_')}`,
            name: cleanName,
            dial,
            city: inferStationCity(preStation, department),
            state: cityName,
            department,
            genre: band === 'AM' ? 'Radio AM' : 'Radio Colombia',
            tags: [band, cityName].filter(Boolean),
            streamUrl: validStreamers[0],
            backupStreamUrl: validStreamers[1] || null,
            alternateStreamUrls: validStreamers.slice(2),
            logo: makeAvatarLogo(cleanName),
            isCurated: false,
          };
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  },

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

  filterByDepartment(stations = [], departmentId) {
    if (!departmentId) return stations;
    return stations.filter(
      st => (st.department || classifyStationDepartment(st)) === departmentId
    );
  },

  filterInternetStations(stations = []) {
    return stations.filter(st => isOnlineOnlyStation(st));
  },

  async searchStations(query, allStations = null) {
    const baseList =
      allStations && allStations.length > 0
        ? allStations
        : await this.getAllStations();

    if (!query || !query.trim()) {
      return baseList;
    }

    const cleanQuery = normalizeRadioText(query);
    const localMatches = baseList.filter(s => {
      if (s._searchText) return s._searchText.includes(cleanQuery);
      return normalizeRadioText(`${s.name} ${s.city} ${s.dial}`).includes(cleanQuery);
    });

    if (localMatches.length >= 10) {
      return localMatches;
    }

    try {
      const url = `/json/stations/byname/${encodeURIComponent(cleanQuery)}?countrycode=CO&limit=40&hidebroken=true`;
      const apiResults = await this.fetchFromApi(url);
      const formatted = this.formatApiStations(apiResults).map(enrichStationIndex);

      const seen = new Set(localMatches.map(m => normalizeRadioText(m.name)));
      const uniqueApi = formatted.filter(
        st => !seen.has(normalizeRadioText(st.name))
      );

      return [...localMatches, ...uniqueApi];
    } catch {
      return localMatches;
    }
  },

  filterByGenre(stations, genreId) {
    if (genreId === 'all' || genreId === 'departments') return stations;

    if (genreId === 'internet') {
      return this.filterInternetStations(stations);
    }

    if (genreId === 'am') {
      return stations.filter(s => {
        const dial = normalizeRadioText(s.dial);
        const name = normalizeRadioText(s.name);
        const tags = (s.tags || []).map(t => normalizeRadioText(t));
        return /\bam\b/.test(dial) || /\bam\b/.test(name) || tags.includes('am');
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
      const text =
        station._searchText ||
        normalizeRadioText(
          `${station.name} ${station.genre} ${(station.tags || []).join(' ')}`
        );
      return keywords.some(kw => text.includes(kw));
    });
  },

  async fetchFromApi(endpoint) {
    for (const mirror of RADIO_API_MIRRORS) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        const response = await fetch(`${mirror}${endpoint}`, {
          signal: controller.signal,
          headers: {
            'User-Agent': RADIO_USER_AGENT,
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
   * Normaliza objetos de Radio Browser: clasifica departamento ANTES de recortar el nombre
   */
  formatApiStations(rawList) {
    return rawList
      .filter(item => item && isValidStreamCandidate(item.url_resolved || item.url))
      .map(item => {
        const stream = (item.url_resolved || item.url).trim();
        const rawName = String(item.name || 'Emisora Colombiana').trim();
        const tags = (item.tags || '')
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);

        // Clasificar departamento ANTES de recortar paréntesis del nombre
        const preClassification = {
          name: rawName,
          city: item.state || '',
          state: item.state || '',
          homepage: item.homepage || '',
          tags,
        };
        const department = classifyStationDepartment(preClassification);
        const cleanName = cleanStationNamePreservingCity(rawName);
        const dial =
          this.extractDialFromName(rawName) ||
          (item.bitrate ? `${item.bitrate} kbps` : 'Online');

        const rawStation = {
          id: `api_${item.stationuuid || item.changeuuid}`,
          name: cleanName,
          dial,
          city: inferStationCity(preClassification, department),
          state: item.state || '',
          homepage: item.homepage || '',
          department,
          genre: tags[0] ? this.capitalize(tags[0]) : 'Radio Colombia',
          tags,
          streamUrl: stream,
          logo: normalizeStationLogo(item.favicon, cleanName),
          votes: item.votes || 0,
          isCurated: false,
        };

        rawStation.isOnlineOnly = isOnlineOnlyStation(rawStation);
        return rawStation;
      });
  },

  extractDialFromName(name) {
    if (!name) return null;
    const match = String(name).match(/\b(\d{2,4}(?:\.\d)?\s*(?:FM|AM))\b/i);
    return match ? match[1].toUpperCase() : null;
  },

  cleanStationName(rawName) {
    return cleanStationNamePreservingCity(rawName);
  },

  capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  },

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
   * Resuelve redirecciones, valida que el stream responda 200 OK (no HTML ni imagen)
   * y parsea playlists .pls / .m3u o detecta HLS (.m3u8)
   */
  async resolvePlayableStream(candidateUrl, depth = 0) {
    if (!isValidStreamCandidate(candidateUrl) || depth > 3) {
      throw new Error('URL de emisora inválida');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), STREAM_PROBE_TIMEOUT_MS);

    try {
      const response = await fetch(candidateUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': RADIO_USER_AGENT,
        },
      });

      clearTimeout(timeoutId);

      const finalUrl = response.url || candidateUrl;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      if (!response.ok) {
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
        throw new Error(`HTTP ${response.status}`);
      }

      if (contentType.includes('text/html') || contentType.startsWith('image/')) {
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
        throw new Error(`Contenido no reproducible (${contentType})`);
      }

      const isExplicitPls =
        /\.pls(\?|$)/i.test(finalUrl) || contentType.includes('scpls');
      const isExplicitM3u8 =
        /\.m3u8(\?|$)/i.test(finalUrl) ||
        finalUrl.toLowerCase().includes('type=live.m3u8') ||
        finalUrl.toLowerCase().includes('type=master.m3u8');
      const isExplicitM3u =
        !isExplicitM3u8 &&
        (/\.m3u(\?|$)/i.test(finalUrl) ||
          contentType.includes('mpegurl') ||
          contentType.includes('x-mpegurl'));

      if (isExplicitM3u8) {
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
        return {
          url: finalUrl,
          type: TrackType.HLS,
          userAgent: RADIO_USER_AGENT,
        };
      }

      if (isExplicitPls || isExplicitM3u) {
        const text = await response.text();
        if (text.includes('#EXT-X-')) {
          return {
            url: finalUrl,
            type: TrackType.HLS,
            userAgent: RADIO_USER_AGENT,
          };
        }

        const innerUrls = [];
        if (isExplicitPls) {
          const matches = text.matchAll(/^File\d+\s*=\s*(.+)$/gim);
          for (const m of matches) {
            if (m[1]) innerUrls.push(m[1].trim());
          }
        } else {
          text.split(/\r?\n/).forEach(line => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#') && /^https?:\/\//i.test(trimmed)) {
              innerUrls.push(trimmed);
            }
          });
        }

        for (const innerUrl of innerUrls) {
          if (isValidStreamCandidate(innerUrl) && innerUrl !== finalUrl) {
            try {
              return await this.resolvePlayableStream(innerUrl, depth + 1);
            } catch {
              // Probar siguiente URL interna de la playlist
            }
          }
        }
        throw new Error('Playlist sin stream de audio válido');
      }

      // Stream de audio directo (AAC / MP3 / Ogg / Shoutcast): cancelar lectura del body
      if (response.body?.cancel) await response.body.cancel().catch(() => {});
      return {
        url: finalUrl,
        type: TrackType.Default,
        userAgent: RADIO_USER_AGENT,
      };
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  },

  /**
   * Construye la lista ordenada de streams candidatos priorizando los no fallidos recientemente
   */
  getOrderedStreamCandidates(station) {
    const raw = [
      station.streamUrl,
      station.backupStreamUrl,
      ...(Array.isArray(station.alternateStreamUrls) ? station.alternateStreamUrls : []),
    ].filter(isValidStreamCandidate);

    const unique = Array.from(new Set(raw));
    const healthy = unique.filter(u => !isStreamRecentlyFailed(u));
    const cooledDown = unique.filter(u => isStreamRecentlyFailed(u));
    return [...healthy, ...cooledDown];
  },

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
      const updated = favs.includes(stationId)
        ? favs.filter(id => id !== stationId)
        : [...favs, stationId];
      await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      return [];
    }
  },

  /**
   * Inicia la reproducción en vivo pre-verificando candidatos y enviando respaldos para failover en runtime
   */
  async playStation(station) {
    const candidates = this.getOrderedStreamCandidates(station);
    if (candidates.length === 0) {
      throw new Error('Esta emisora no tiene una señal de audio disponible.');
    }

    let resolved = null;
    let activeSourceUrl = candidates[0];
    let remainingFallbacks = candidates.slice(1);

    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      try {
        resolved = await this.resolvePlayableStream(candidate);
        activeSourceUrl = candidate;
        clearStreamFailed(candidate);
        remainingFallbacks = candidates.slice(i + 1);
        break;
      } catch {
        markStreamFailed(candidate);
      }
    }

    // Si todas fallan pre-check (ej. servidor Shoutcast estricto), intentar la primera directo en TrackPlayer
    const finalUrl = resolved?.url || candidates[0];
    const finalType =
      resolved?.type ||
      (/\.m3u8(\?|$)/i.test(finalUrl) ? TrackType.HLS : TrackType.Default);

    const fallbackArtwork = makeAvatarLogo(station.name);
    const radioTrack = {
      id: `radio_${station.id}`,
      url: finalUrl,
      type: finalType,
      userAgent: resolved?.userAgent || RADIO_USER_AGENT,
      activeSourceUrl,
      fallbackStreams: remainingFallbacks,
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
