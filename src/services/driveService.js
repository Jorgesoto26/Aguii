// src/services/driveService.js
// Cliente y motor de escaneo de Google Drive API v3 (ADR-001 & ADR-002)

import AsyncStorage from '@react-native-async-storage/async-storage';
import { eventBus, EVENTS } from '../utils/eventBus';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const STORAGE_DRIVE_TOKEN_KEY = '@aguii_drive_access_token';

// Mime types de audio compatibles
const AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/flac',
  'audio/x-flac',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/ogg',
];

const AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.flac', '.wav', '.aac', '.ogg'];

export const driveService = {
  /**
   * Guarda el token de acceso de Google Drive de forma persistente
   */
  async saveAccessToken(token) {
    try {
      if (token) {
        await AsyncStorage.setItem(STORAGE_DRIVE_TOKEN_KEY, token.trim());
      } else {
        await AsyncStorage.removeItem(STORAGE_DRIVE_TOKEN_KEY);
      }
    } catch (e) {
      console.log('Error guardando access token de Drive:', e);
    }
  },

  /**
   * Obtiene el token de acceso almacenado de Google Drive
   */
  async getAccessToken() {
    try {
      return await AsyncStorage.getItem(STORAGE_DRIVE_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  /**
   * Valida un token de acceso de Google Drive
   */
  async validateToken(accessToken) {
    try {
      const response = await fetch(`${DRIVE_API_BASE}/about?fields=user`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) return { valid: false, error: 'Token inválido o expirado' };
      const data = await response.json();
      return { valid: true, user: data.user };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  },

  /**
   * Busca carpetas por nombre (ej. 'Aguii' o 'Media')
   */
  async findFolderByName(folderName, accessToken, parentId = null) {
    let q = `mimeType = 'application/vnd.google-apps.folder' and name = '${folderName}' and trashed = false`;
    if (parentId) {
      q += ` and '${parentId}' in parents`;
    }

    const url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=files(id, name)&pageSize=10`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) throw new Error('Error al buscar carpetas en Google Drive');
    const data = await response.json();
    return data.files || [];
  },

  /**
   * Lista subcarpetas dentro de una carpeta padre
   */
  async listSubfolders(parentFolderId, accessToken) {
    const q = `mimeType = 'application/vnd.google-apps.folder' and '${parentFolderId}' in parents and trashed = false`;
    let pageToken = null;
    let allFolders = [];

    do {
      let url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=nextPageToken, files(id, name)&pageSize=100`;
      if (pageToken) url += `&pageToken=${pageToken}`;

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!response.ok) break;
      const data = await response.json();
      if (data.files) allFolders = allFolders.concat(data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);

    return allFolders;
  },

  /**
   * Lista archivos de audio dentro de una carpeta específica
   */
  async listAudioFiles(parentFolderId, accessToken) {
    const q = `'${parentFolderId}' in parents and trashed = false`;
    let pageToken = null;
    let audioFiles = [];

    do {
      let url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=nextPageToken, files(id, name, mimeType, size, modifiedTime)&pageSize=100`;
      if (pageToken) url += `&pageToken=${pageToken}`;

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!response.ok) break;
      const data = await response.json();
      if (data.files) {
        const filtered = data.files.filter(file => {
          if (AUDIO_MIME_TYPES.includes(file.mimeType)) return true;
          const lowerName = (file.name || '').toLowerCase();
          return AUDIO_EXTENSIONS.some(ext => lowerName.endsWith(ext));
        });
        audioFiles = audioFiles.concat(filtered);
      }
      pageToken = data.nextPageToken;
    } while (pageToken);

    return audioFiles;
  },

  /**
   * Busca archivos de imagen (cover.jpg, folder.jpg) en una carpeta
   */
  async findFolderCover(parentFolderId, accessToken) {
    const q = `'${parentFolderId}' in parents and mimeType contains 'image/' and trashed = false`;
    const url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=files(id, name)&pageSize=10`;

    try {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) return null;
      const data = await response.json();
      const files = data.files || [];

      // Priorizar nombres estándar de portadas
      const preferred = files.find(f => {
        const name = (f.name || '').toLowerCase();
        return name.startsWith('cover') || name.startsWith('folder') || name.startsWith('front');
      });

      return preferred || files[0] || null;
    } catch {
      return null;
    }
  },

  /**
   * Parsea el nombre de una pista (ej. '01 - Cancion.mp3', '02. Cancion.flac')
   */
  parseTrackFilename(filename) {
    // Quitar extensión
    const baseName = filename.replace(/\.[^/.]+$/, '').trim();

    // Regex para detectar número de pista al inicio: '01 - Título', '01. Título', '01 Título'
    const match = baseName.match(/^(\d{1,3})[\s._-]+(.*)$/);
    if (match) {
      return {
        trackNumber: parseInt(match[1], 10),
        title: match[2].trim(),
      };
    }

    return {
      trackNumber: 1,
      title: baseName,
    };
  },

  /**
   * Parsea canciones sueltas sin carpeta estructurada
   * Ej: 'Queen - Bohemian Rhapsody.mp3', '01 - Michael Jackson - Billie Jean.mp3', 'Cancion.mp3'
   */
  parseLooseTrack(filename, defaultArtist = 'Desconocido') {
    const baseName = filename.replace(/\.[^/.]+$/, '').trim();

    // Caso 1: '01 - Artista - Título'
    const matchTrackArtistTitle = baseName.match(/^(\d{1,3})[\s._-]+([^-]+)-(.*)$/);
    if (matchTrackArtistTitle) {
      return {
        trackNumber: parseInt(matchTrackArtistTitle[1], 10),
        artist: matchTrackArtistTitle[2].trim(),
        title: matchTrackArtistTitle[3].trim(),
        album: 'Singles',
      };
    }

    // Caso 2: 'Artista - Título'
    const matchArtistTitle = baseName.match(/^([^-]+)-(.*)$/);
    if (matchArtistTitle) {
      return {
        trackNumber: 1,
        artist: matchArtistTitle[1].trim(),
        title: matchArtistTitle[2].trim(),
        album: 'Singles',
      };
    }

    // Caso 3: '01 - Título'
    const matchTrackTitle = baseName.match(/^(\d{1,3})[\s._-]+(.*)$/);
    if (matchTrackTitle) {
      return {
        trackNumber: parseInt(matchTrackTitle[1], 10),
        artist: defaultArtist,
        title: matchTrackTitle[2].trim(),
        album: 'Singles',
      };
    }

    // Caso 4: Solo título
    return {
      trackNumber: 1,
      artist: defaultArtist,
      title: baseName,
      album: 'Singles',
    };
  },

  buildTrackObject(
    file,
    parentId,
    artistName,
    albumTitle,
    trackTitle,
    trackNumber,
    year = null,
    localCoverId = null
  ) {
    const extension = (file.name || '').split('.').pop() || 'mp3';
    return {
      driveFileId: file.id,
      driveParentId: parentId,
      fileName: file.name,
      mimeType: file.mimeType || 'audio/mpeg',
      extension: `.${extension.toLowerCase()}`,
      sizeBytes: parseInt(file.size || '0', 10),
      artistName: artistName || 'Desconocido',
      albumTitle: albumTitle || 'Singles',
      albumYear: year,
      trackTitle: trackTitle || file.name,
      trackNumber: trackNumber || 1,
      discNumber: 1,
      localCoverFileId: localCoverId || null,
    };
  },

  /**
   * Parsea el nombre de la carpeta del álbum (ej. '1975 - A Night at the Opera', 'Abbey Road (1969)')
   */
  parseAlbumFolder(folderName) {
    const clean = folderName.trim();

    // Formato: '1975 - Nombre del Álbum'
    const matchLeadingYear = clean.match(/^(\d{4})[\s._-]+(.*)$/);
    if (matchLeadingYear) {
      return {
        year: parseInt(matchLeadingYear[1], 10),
        title: matchLeadingYear[2].trim(),
      };
    }

    // Formato: 'Nombre del Álbum (1975)'
    const matchTrailingYear = clean.match(/^(.*?)\s*\((\d{4})\)$/);
    if (matchTrailingYear) {
      return {
        year: parseInt(matchTrailingYear[2], 10),
        title: matchTrailingYear[1].trim(),
      };
    }

    return {
      year: null,
      title: clean,
    };
  },

  /**
   * Escanea toda la estructura de Música en Drive (ADR-002)
   * Admite:
   * 1. Canciones sueltas en Music/
   * 2. Canciones directas en Music/[Artista]/
   * 3. Estructura completa Music/[Artista]/[Álbum]/[Pistas]
   */
  async scanMusicHierarchy(musicFolderId, accessToken, onProgress = () => {}) {
    onProgress({ status: 'iniciando', message: 'Explorando canciones y carpetas...', scanned: 0 });
    eventBus.emit(EVENTS.DRIVE_SCAN_PROGRESS, { status: 'iniciando', scanned: 0 });

    const discoveredTracks = [];
    let trackCounter = 0;

    const reportProgress = (msg, artist = '') => {
      onProgress({
        status: 'escaneando',
        message: msg,
        artist,
        scanned: trackCounter,
      });
      if (trackCounter % 5 === 0) {
        eventBus.emit(EVENTS.DRIVE_SCAN_PROGRESS, {
          status: 'escaneando',
          scanned: trackCounter,
        });
      }
    };

    // 1. Pistas sueltas directamente dentro de la carpeta Music/
    try {
      const rootAudioFiles = await this.listAudioFiles(musicFolderId, accessToken);
      for (const file of rootAudioFiles) {
        const parsed = this.parseLooseTrack(file.name);
        discoveredTracks.push(
          this.buildTrackObject(
            file,
            musicFolderId,
            parsed.artist,
            parsed.album,
            parsed.title,
            parsed.trackNumber
          )
        );
        trackCounter++;
        reportProgress(`Pista: ${parsed.title}`, parsed.artist);
      }
    } catch (e) {
      console.log('Error escaneando audios raíz en Music:', e);
    }

    // 2. Subcarpetas (Artistas o Álbumes directos)
    const subfolders = await this.listSubfolders(musicFolderId, accessToken);

    for (let a = 0; a < subfolders.length; a++) {
      const folder = subfolders[a];
      const folderName = folder.name;
      reportProgress(`Explorando: ${folderName}`, folderName);

      // Audios directos en esta subcarpeta (ej. Music / Queen / Bohemian Rhapsody.mp3)
      const directAudio = await this.listAudioFiles(folder.id, accessToken);
      if (directAudio.length > 0) {
        for (const file of directAudio) {
          const parsed = this.parseLooseTrack(file.name, folderName);
          discoveredTracks.push(
            this.buildTrackObject(
              file,
              folder.id,
              folderName,
              parsed.album || 'Singles',
              parsed.title,
              parsed.trackNumber
            )
          );
          trackCounter++;
          reportProgress(`Pista: ${parsed.title}`, folderName);
        }
      }

      // Subcarpetas anidadas (ej. Music / Queen / [1975] A Night at the Opera / song.mp3)
      const nestedFolders = await this.listSubfolders(folder.id, accessToken);
      for (let b = 0; b < nestedFolders.length; b++) {
        const albumFolder = nestedFolders[b];
        const albumData = this.parseAlbumFolder(albumFolder.name);
        const localCoverFile = await this.findFolderCover(albumFolder.id, accessToken);
        const albumAudio = await this.listAudioFiles(albumFolder.id, accessToken);

        for (const file of albumAudio) {
          const trackData = this.parseTrackFilename(file.name);
          discoveredTracks.push(
            this.buildTrackObject(
              file,
              albumFolder.id,
              folderName,
              albumData.title,
              trackData.title,
              trackData.trackNumber,
              albumData.year,
              localCoverFile?.id || null
            )
          );
          trackCounter++;
          reportProgress(`Pista: ${trackData.title}`, folderName);
        }
      }
    }

    onProgress({
      status: 'completado',
      message: `Escaneo finalizado. ${trackCounter} canciones encontradas.`,
      scanned: trackCounter,
    });
    eventBus.emit(EVENTS.DRIVE_SCAN_PROGRESS, {
      status: 'completado',
      scanned: trackCounter,
    });

    return discoveredTracks;
  },
};

export default driveService;

