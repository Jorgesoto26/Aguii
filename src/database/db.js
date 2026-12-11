// src/database/db.js
// Motor SQLite Local Offline-First oficial (Zenda Blueprint)

import { enablePromise, openDatabase } from 'react-native-sqlite-storage';
import { SQLITE_DB_NAME } from '../config/env';

enablePromise(true);

let dbInstance = null;
let dbInitializationPromise = null;

export const getDbConnection = async () => {
  if (dbInstance) return dbInstance;
  if (!dbInitializationPromise) {
    dbInitializationPromise = (async () => {
      const db = await openDatabase({ name: SQLITE_DB_NAME, location: 'default' });
      await ensureDatabaseIntegrity(db);
      dbInstance = db;
      return db;
    })();
  }
  return dbInitializationPromise;
};

/**
 * Migración dinámica de columnas sin romper bases existentes (Zenda)
 */
async function ensureColumnExists(db, table, column, colType = 'TEXT') {
  try {
    const results = await db.executeSql(`PRAGMA table_info(${table})`);
    let exists = false;
    if (results && results.length) {
      results.forEach(res => {
        for (let i = 0; i < res.rows.length; i++) {
          if (res.rows.item(i)?.name?.toLowerCase() === column.toLowerCase()) {
            exists = true;
            break;
          }
        }
      });
    }
    if (!exists) {
      await db.executeSql(`ALTER TABLE ${table} ADD COLUMN ${column} ${colType}`);
    }
  } catch (err) {
    console.log(`ensureColumnExists error on ${table}.${column}:`, err);
  }
}

/**
 * Crea las tablas locales necesarias para reproducción y navegación offline
 */
export async function ensureDatabaseIntegrity(db) {
  try {
    // 1. Biblioteca activa y sincronización
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_libraries (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'owner',
        updated_at TEXT NOT NULL
      );
    `);

    // 2. Artistas
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_artists (
        id TEXT PRIMARY KEY,
        library_id TEXT NOT NULL,
        name TEXT NOT NULL,
        sort_name TEXT,
        image_path TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    // 3. Álbumes
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_albums (
        id TEXT PRIMARY KEY,
        library_id TEXT NOT NULL,
        title TEXT NOT NULL,
        artist_id TEXT,
        artist_name TEXT,
        release_year INTEGER,
        cover_path TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    // 4. Canciones / Pistas (Cache local para arranque instantáneo)
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_tracks (
        id TEXT PRIMARY KEY,
        library_id TEXT NOT NULL,
        title TEXT NOT NULL,
        artist_id TEXT,
        artist_name TEXT,
        album_id TEXT,
        album_title TEXT,
        cover_path TEXT,
        duration_ms INTEGER,
        track_number INTEGER DEFAULT 1,
        disc_number INTEGER DEFAULT 1,
        drive_file_id TEXT,
        is_favorite INTEGER DEFAULT 0,
        last_played_at TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    // 5. Cola de sincronización de eventos offline (idempotencia Zenda)
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_sync_queue (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pendiente',
        created_at TEXT NOT NULL
      );
    `);

    // 6. Películas (Audiovisual Zenda)
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_movies (
        id TEXT PRIMARY KEY,
        library_id TEXT NOT NULL,
        title TEXT NOT NULL,
        release_year INTEGER,
        duration_minutes INTEGER,
        overview TEXT,
        poster_path TEXT,
        backdrop_path TEXT,
        drive_file_id TEXT,
        last_position_ms INTEGER DEFAULT 0,
        playback_progress REAL DEFAULT 0.0,
        is_favorite INTEGER DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `);

    // 7. Series (Audiovisual Zenda)
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_series (
        id TEXT PRIMARY KEY,
        library_id TEXT NOT NULL,
        title TEXT NOT NULL,
        first_air_year INTEGER,
        total_seasons INTEGER DEFAULT 1,
        overview TEXT,
        poster_path TEXT,
        backdrop_path TEXT,
        is_favorite INTEGER DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `);

    // 8. Temporadas
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_seasons (
        id TEXT PRIMARY KEY,
        series_id TEXT NOT NULL,
        library_id TEXT NOT NULL,
        season_number INTEGER NOT NULL,
        title TEXT,
        poster_path TEXT,
        updated_at TEXT NOT NULL
      );
    `);

    // 9. Episodios
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_episodes (
        id TEXT PRIMARY KEY,
        season_id TEXT NOT NULL,
        series_id TEXT NOT NULL,
        library_id TEXT NOT NULL,
        title TEXT NOT NULL,
        episode_number INTEGER NOT NULL,
        season_number INTEGER NOT NULL,
        duration_minutes INTEGER,
        overview TEXT,
        still_path TEXT,
        drive_file_id TEXT,
        last_position_ms INTEGER DEFAULT 0,
        playback_progress REAL DEFAULT 0.0,
        updated_at TEXT NOT NULL
      );
    `);

    // 10. Listas de Reproducción (Playlists - Zenda)
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_playlists (
        id TEXT PRIMARY KEY,
        library_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        content_mode TEXT NOT NULL DEFAULT 'music',
        artwork_path TEXT,
        is_favorite INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // 11. Ítems de Listas de Reproducción
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS local_playlist_items (
        id TEXT PRIMARY KEY,
        playlist_id TEXT NOT NULL,
        media_item_id TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        added_at TEXT NOT NULL
      );
    `);

    // Migraciones preventivas de columnas
    await ensureColumnExists(db, 'local_tracks', 'drive_file_id', 'TEXT');
    await ensureColumnExists(db, 'local_tracks', 'is_favorite', 'INTEGER');
    await ensureColumnExists(db, 'local_tracks', 'play_count', 'INTEGER');
    await ensureColumnExists(db, 'local_albums', 'cover_path', 'TEXT');
    await ensureColumnExists(db, 'local_movies', 'backdrop_path', 'TEXT');
    await ensureColumnExists(db, 'local_movies', 'last_position_ms', 'INTEGER');
    await ensureColumnExists(db, 'local_movies', 'playback_progress', 'REAL');
    await ensureColumnExists(db, 'local_movies', 'play_count', 'INTEGER');
    await ensureColumnExists(db, 'local_episodes', 'last_position_ms', 'INTEGER');
    await ensureColumnExists(db, 'local_episodes', 'playback_progress', 'REAL');
    await ensureColumnExists(db, 'local_episodes', 'play_count', 'INTEGER');
  } catch (err) {
    console.log('ensureDatabaseIntegrity error:', err);
  }
}

/**
 * Helper para obtener datos limpios como array de objetos planos
 */
export const getData = async (db, query, params = []) => {
  try {
    const results = await db.executeSql(query, params);
    const rows = [];
    if (results && results.length > 0) {
      const result = results[0];
      for (let i = 0; i < result.rows.length; i++) {
        rows.push(result.rows.item(i));
      }
    }
    return rows;
  } catch (error) {
    console.log('db.getData error:', error);
    return [];
  }
};

/**
 * Helper para inserción limpia por lotes
 */
export const insertTables = async (db, tableName, fieldsArray) => {
  if (!fieldsArray || fieldsArray.length === 0) return true;
  try {
    for (const item of fieldsArray) {
      const keys = Object.keys(item);
      const values = Object.values(item);
      const placeholders = keys.map(() => '?').join(', ');
      const sql = `INSERT OR REPLACE INTO ${tableName} (${keys.join(', ')}) VALUES (${placeholders});`;
      await db.executeSql(sql, values);
    }
    return true;
  } catch (error) {
    console.log(`db.insertTables on ${tableName} error:`, error);
    return false;
  }
};

/**
 * Helper para ejecución de updates transaccionales
 */
export const updateData = async (db, query, params = []) => {
  try {
    const [result] = await db.executeSql(query, params);
    return result.rowsAffected > 0;
  } catch (error) {
    console.log('db.updateData error:', error);
    return false;
  }
};

