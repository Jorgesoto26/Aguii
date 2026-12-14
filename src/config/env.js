// src/config/env.js
// Configuración centralizada de variables de entorno para Agüií

export const ENV = {
  // Configuración de Supabase Backend (Reemplazar con tus credenciales de proyecto)
  SUPABASE_URL: process.env.SUPABASE_URL || 'https://tu-proyecto.supabase.co',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || 'tu-anon-key-aqui',

  // Configuración Google OAuth 2.0 PKCE para Apps Nativas
  GOOGLE_WEB_CLIENT_ID:
    process.env.GOOGLE_WEB_CLIENT_ID ||
    '492717939882-li99419eajskpi5rfpj8cldm50qslijb.apps.googleusercontent.com',
  GOOGLE_ANDROID_CLIENT_ID:
    process.env.GOOGLE_ANDROID_CLIENT_ID ||
    '492717939882-qju80khpl5eklolu53nehiaac7h2306v.apps.googleusercontent.com',
  GOOGLE_IOS_CLIENT_ID: process.env.GOOGLE_IOS_CLIENT_ID || '',

  // Nombre de la base de datos local SQLite (Offline-First Zenda)
  SQLITE_DB_NAME: 'Aguii.db',

  // Modo Radio Pública (oculta temporalmente Drive, bibliotecas personales y login para Play Store)
  RADIO_ONLY_MODE: true,
};

export const {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  GOOGLE_WEB_CLIENT_ID,
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
  SQLITE_DB_NAME,
  RADIO_ONLY_MODE,
} = ENV;

export default ENV;

