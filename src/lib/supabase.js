// src/lib/supabase.js
// Cliente Supabase oficial con persistencia en AsyncStorage y ensureAuthenticatedSession() (Zenda Blueprint)

import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config/env';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: AsyncStorage,
  },
});

/**
 * Patrón de Sesión Activa Obligatoria de Zenda:
 * En dispositivos móviles, cuando la app pasa a segundo plano, el temporizador interno de
 * renovación de token de Supabase se congela. Al volver a abrir la app, el token JWT puede
 * haber expirado, arrojando errores 401.
 *
 * Regla: Todos los servicios que consulten Supabase deben invocar ensureAuthenticatedSession()
 * antes de realizar la llamada crítica.
 */
export async function ensureAuthenticatedSession() {
  try {
    const isLoggedOut = await AsyncStorage.getItem('app_logged_out');
    if (isLoggedOut === 'true') return null;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session) {
      const nowSec = Math.floor(Date.now() / 1000);
      // Si expira en menos de 120 segundos, forzar renovación preventiva
      if (session.expires_at && session.expires_at < nowSec + 120) {
        const { data: refreshData, error: refreshErr } =
          await supabase.auth.refreshSession();
        if (!refreshErr && refreshData?.session) return refreshData.session;
      }
      return session;
    }

    const { data: refreshData, error: refreshErr } =
      await supabase.auth.refreshSession();
    if (!refreshErr && refreshData?.session) return refreshData.session;
  } catch (err) {
    console.log('ensureAuthenticatedSession error:', err);
  }
  return null;
}

export default supabase;

