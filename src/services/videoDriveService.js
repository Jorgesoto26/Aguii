// src/services/videoDriveService.js
// Servicio de escaneo e ingesta de Películas y Series en Google Drive (ADR-001 & ADR-002)

import { driveService } from './driveService';

const VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/x-matroska',
  'video/webm',
  'video/x-msvideo',
  'video/quicktime',
  'video/x-m4v',
  'video/ogg',
  'video/3gpp',
];

const VIDEO_EXTENSIONS = ['.mp4', '.mkv', '.webm', '.avi', '.mov', '.m4v'];

// Regex para detectar año en películas: "Interstellar (2014)" o "Gladiator.2000.1080p"
const MOVIE_NAME_REGEX = /^(.+?)[ ._(-]+(19\d{2}|20\d{2})[ ._)-]*(.*)$/i;

// Regex para temporadas: "Temporada 01", "Season 2", "T1", "S03"
const SEASON_FOLDER_REGEX = /(?:temporada|season|temp|t|s)[ ._-]*(\d{1,2})/i;

// Regex para episodios: "S01E04", "1x04", "s1e4", "E04"
const EPISODE_NAME_REGEX = /(?:s|temporada|temp)?(\d{1,2})[ex._-](\d{1,2})(?:[ ._-]+(.*))?/i;

const POSTER_NAMES = [
  'poster.jpg',
  'poster.png',
  'poster.webp',
  'cover.jpg',
  'cover.png',
  'folder.jpg',
  'fanart.jpg',
];

export const videoDriveService = {
  /**
   * Obtiene archivos de vídeo dentro de una carpeta de Drive
   */
  async listVideoFiles(folderId, accessToken) {
    let pageToken = null;
    const videoFiles = [];

    do {
      const q = `'${folderId}' in parents and trashed = false`;
      let url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        q
      )}&fields=nextPageToken, files(id, name, mimeType, size, modifiedTime)&pageSize=100`;
      if (pageToken) url += `&pageToken=${pageToken}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) break;

      const data = await res.json();
      const files = data.files || [];

      for (const f of files) {
        const isVideoMime = VIDEO_MIME_TYPES.includes(f.mimeType);
        const hasVideoExt = VIDEO_EXTENSIONS.some(ext =>
          f.name.toLowerCase().endsWith(ext)
        );
        if (isVideoMime || hasVideoExt) {
          videoFiles.push(f);
        }
      }
      pageToken = data.nextPageToken;
    } while (pageToken);

    return videoFiles;
  },

  /**
   * Busca póster o carátula local dentro de una carpeta
   */
  async findFolderPoster(folderId, accessToken) {
    try {
      const q = `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`;
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        q
      )}&fields=files(id, name, thumbnailLink)&pageSize=20`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return null;

      const data = await res.json();
      const files = data.files || [];

      const match = files.find(f =>
        POSTER_NAMES.includes(f.name.toLowerCase())
      );
      if (match) {
        return `https://drive.google.com/thumbnail?id=${match.id}&sz=w800`;
      }
      return null;
    } catch {
      return null;
    }
  },

  /**
   * Limpia y parsea el nombre de un archivo o carpeta de película
   */
  parseMovieName(rawName) {
    let clean = rawName;
    for (const ext of VIDEO_EXTENSIONS) {
      if (clean.toLowerCase().endsWith(ext)) {
        clean = clean.slice(0, -ext.length);
        break;
      }
    }

    const match = clean.match(MOVIE_NAME_REGEX);
    if (match) {
      const title = match[1].replace(/[._]/g, ' ').trim();
      const year = parseInt(match[2], 10);
      return { title, year };
    }

    return {
      title: clean.replace(/[._]/g, ' ').trim(),
      year: null,
    };
  },

  /**
   * Parsea el nombre de un archivo de episodio
   */
  parseEpisodeName(fileName, defaultSeasonNumber = 1) {
    let clean = fileName;
    for (const ext of VIDEO_EXTENSIONS) {
      if (clean.toLowerCase().endsWith(ext)) {
        clean = clean.slice(0, -ext.length);
        break;
      }
    }

    const match = clean.match(EPISODE_NAME_REGEX);
    if (match) {
      const season = parseInt(match[1], 10);
      const episode = parseInt(match[2], 10);
      let title = match[3] ? match[3].replace(/[._]/g, ' ').trim() : null;
      if (title && title.startsWith('-')) title = title.replace(/^[- ]+/, '');

      return {
        seasonNumber: season,
        episodeNumber: episode,
        title: title || `Episodio ${episode}`,
      };
    }

    return {
      seasonNumber: defaultSeasonNumber,
      episodeNumber: 1,
      title: clean.replace(/[._]/g, ' ').trim(),
    };
  },

  /**
   * Escanea recursivamente la carpeta de Películas
   */
  async scanMoviesHierarchy(moviesFolderId, accessToken, onProgress = () => {}) {
    const movies = [];
    const subfolders = await driveService.listSubfolders(moviesFolderId, accessToken);

    // Caso 1: Películas dentro de subcarpetas "Peliculas/[Titulo] (Año)/"
    for (let i = 0; i < subfolders.length; i++) {
      const folder = subfolders[i];
      onProgress({
        current: i + 1,
        total: subfolders.length,
        message: `Escaneando: ${folder.name}`,
      });

      const [videoFiles, posterUrl] = await Promise.all([
        this.listVideoFiles(folder.id, accessToken),
        this.findFolderPoster(folder.id, accessToken),
      ]);

      if (videoFiles.length > 0) {
        // Tomar el archivo principal (el más grande si hay varios)
        const mainVideo = videoFiles.sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))[0];
        const parsed = this.parseMovieName(folder.name || mainVideo.name);

        movies.push({
          title: parsed.title,
          releaseYear: parsed.year,
          driveFileId: mainVideo.id,
          fileName: mainVideo.name,
          fileSize: Number(mainVideo.size) || 0,
          mimeType: mainVideo.mimeType || 'video/mp4',
          posterUrl,
          folderId: folder.id,
        });
      }
    }

    // Caso 2: Películas sueltas directamente dentro de "Peliculas/"
    const rootVideoFiles = await this.listVideoFiles(moviesFolderId, accessToken);
    for (const vFile of rootVideoFiles) {
      const parsed = this.parseMovieName(vFile.name);
      movies.push({
        title: parsed.title,
        releaseYear: parsed.year,
        driveFileId: vFile.id,
        fileName: vFile.name,
        fileSize: Number(vFile.size) || 0,
        mimeType: vFile.mimeType || 'video/mp4',
        posterUrl: null,
        folderId: moviesFolderId,
      });
    }

    return movies;
  },

  /**
   * Escanea recursivamente la carpeta de Series (Series -> Temporadas -> Episodios)
   */
  async scanSeriesHierarchy(seriesFolderId, accessToken, onProgress = () => {}) {
    const seriesList = [];
    const seriesFolders = await driveService.listSubfolders(seriesFolderId, accessToken);

    for (let i = 0; i < seriesFolders.length; i++) {
      const seriesFolder = seriesFolders[i];
      onProgress({
        current: i + 1,
        total: seriesFolders.length,
        message: `Escaneando serie: ${seriesFolder.name}`,
      });

      const seriesPoster = await this.findFolderPoster(seriesFolder.id, accessToken);
      const seasonFolders = await driveService.listSubfolders(seriesFolder.id, accessToken);

      const seasons = [];

      for (const seasonFolder of seasonFolders) {
        const seasonMatch = seasonFolder.name.match(SEASON_FOLDER_REGEX);
        const seasonNum = seasonMatch ? parseInt(seasonMatch[1], 10) : 1;

        const [episodesFiles, seasonPoster] = await Promise.all([
          this.listVideoFiles(seasonFolder.id, accessToken),
          this.findFolderPoster(seasonFolder.id, accessToken),
        ]);

        const episodes = episodesFiles.map(epFile => {
          const parsed = this.parseEpisodeName(epFile.name, seasonNum);
          return {
            title: parsed.title,
            seasonNumber: parsed.seasonNumber || seasonNum,
            episodeNumber: parsed.episodeNumber,
            driveFileId: epFile.id,
            fileName: epFile.name,
            fileSize: Number(epFile.size) || 0,
            mimeType: epFile.mimeType || 'video/mp4',
            stillUrl: seasonPoster || seriesPoster,
          };
        });

        // Ordenar episodios por número
        episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);

        seasons.push({
          seasonNumber: seasonNum,
          title: seasonFolder.name,
          posterUrl: seasonPoster || seriesPoster,
          folderId: seasonFolder.id,
          episodes,
        });
      }

      // Si no había subcarpetas de temporadas, verificar si los episodios están directos
      if (seasonFolders.length === 0) {
        const directEpisodes = await this.listVideoFiles(seriesFolder.id, accessToken);
        if (directEpisodes.length > 0) {
          const episodes = directEpisodes.map(epFile => {
            const parsed = this.parseEpisodeName(epFile.name, 1);
            return {
              title: parsed.title,
              seasonNumber: parsed.seasonNumber || 1,
              episodeNumber: parsed.episodeNumber,
              driveFileId: epFile.id,
              fileName: epFile.name,
              fileSize: Number(epFile.size) || 0,
              mimeType: epFile.mimeType || 'video/mp4',
              stillUrl: seriesPoster,
            };
          });

          episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);

          seasons.push({
            seasonNumber: 1,
            title: 'Temporada 1',
            posterUrl: seriesPoster,
            folderId: seriesFolder.id,
            episodes,
          });
        }
      }

      // Ordenar temporadas
      seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);

      seriesList.push({
        title: seriesFolder.name.replace(/[._]/g, ' ').trim(),
        posterUrl: seriesPoster,
        totalSeasons: seasons.length,
        seasons,
      });
    }

    return seriesList;
  },
};

export default videoDriveService;

