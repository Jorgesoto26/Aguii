// src/services/authService.js
// Servicio centralizado de Autenticación y Perfil en Supabase (Zenda Blueprint)

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, ensureAuthenticatedSession } from '../lib/supabase';
import { eventBus, EVENTS } from '../utils/eventBus';

export const authService = {
  /**
   * Iniciar sesión con correo y contraseña
   */
  async signIn(email, password) {
    if (!email || !password) throw new Error('Por favor ingresa correo y contraseña.');

    await AsyncStorage.removeItem('app_logged_out');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) throw new Error(error.message || 'Error al iniciar sesión');

    // Auto-onboarding: Asegurar o crear la biblioteca personal del usuario
    const library = await this.ensureUserLibrary();

    eventBus.emit(EVENTS.AUTH_STATE_CHANGED, { session: data.session, user: data.user, library });
    return { session: data.session, user: data.user, library };
  },

  /**
   * Registro de nuevo usuario
   */
  async signUp(email, password, displayName = '') {
    if (!email || !password) throw new Error('Por favor completa los campos requeridos.');

    await AsyncStorage.removeItem('app_logged_out');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          display_name: displayName.trim() || split_email(email),
        },
      },
    });

    if (error) throw new Error(error.message || 'Error al registrar usuario');

    if (data.session) {
      const library = await this.ensureUserLibrary();
      eventBus.emit(EVENTS.AUTH_STATE_CHANGED, { session: data.session, user: data.user, library });
    }

    return data;
  },

  /**
   * Cerrar sesión de forma segura
   */
  async signOut() {
    try {
      await AsyncStorage.setItem('app_logged_out', 'true');
      await supabase.auth.signOut();
      eventBus.emit(EVENTS.AUTH_STATE_CHANGED, { session: null, user: null, library: null });
      return true;
    } catch (error) {
      console.log('authService.signOut error:', error);
      return false;
    }
  },

  /**
   * Obtiene la sesión actual válida con renovación preventiva
   */
  async getSession() {
    return ensureAuthenticatedSession();
  },

  /**
   * Obtiene o inicializa la biblioteca personal del usuario mediante RPC
   */
  async ensureUserLibrary() {
    try {
      await ensureAuthenticatedSession();
      const { data, error } = await supabase.rpc('get_or_create_user_library', {
        p_name: 'Mi Biblioteca',
      });

      if (error) {
        console.log('Error llamando get_or_create_user_library:', error);
        return null;
      }

      eventBus.emit(EVENTS.LIBRARY_CHANGED, data);
      return data;
    } catch (err) {
      console.log('authService.ensureUserLibrary error:', err);
      return null;
    }
  },

  /**
   * Obtiene los datos del perfil del usuario logueado
   */
  async getProfile() {
    try {
      const session = await ensureAuthenticatedSession();
      if (!session) return null;

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.log('authService.getProfile error:', error);
      return null;
    }
  },
};

function split_email(email) {
  return (email || '').split('@')[0];
}

export default authService;

