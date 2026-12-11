// src/context/AuthContext.js
// Contexto global de autenticación, perfil y biblioteca activa (Zenda Blueprint)

import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { eventBus, EVENTS } from '../utils/eventBus';
import { supabase } from '../lib/supabase';

// Modo de desarrollo: omite el inicio de sesión y navega directamente a la app
export const DEV_BYPASS_AUTH = true;

export const DEV_MOCK_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'desarrollo@aguii.app',
  user_metadata: { full_name: 'Usuario Agüií' },
};

export const DEV_MOCK_PROFILE = {
  id: '00000000-0000-0000-0000-000000000001',
  full_name: 'Usuario Agüií',
  avatar_url: null,
};

export const DEV_MOCK_LIBRARY = {
  id: '00000000-0000-0000-0000-000000000001',
  library_id: '00000000-0000-0000-0000-000000000001',
  name: 'Mi Biblioteca Multimedia',
  owner_id: '00000000-0000-0000-0000-000000000001',
  role: 'owner',
};

const AuthContext = createContext({
  user: null,
  session: null,
  profile: null,
  library: null,
  loading: true,
  signIn: async () => {},
  signUp: async () => {},
  signOut: async () => {},
  refreshLibrary: async () => {},
});

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(
    DEV_BYPASS_AUTH ? { user: DEV_MOCK_USER, access_token: 'dev-token' } : null
  );
  const [user, setUser] = useState(DEV_BYPASS_AUTH ? DEV_MOCK_USER : null);
  const [profile, setProfile] = useState(DEV_BYPASS_AUTH ? DEV_MOCK_PROFILE : null);
  const [library, setLibrary] = useState(DEV_BYPASS_AUTH ? DEV_MOCK_LIBRARY : null);
  const [loading, setLoading] = useState(!DEV_BYPASS_AUTH);

  // Inicialización de la sesión al montar la app
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const currentSession = await authService.getSession();
        if (currentSession && isMounted) {
          setSession(currentSession);
          setUser(currentSession.user);

          const [userProfile, userLib] = await Promise.all([
            authService.getProfile(),
            authService.ensureUserLibrary(),
          ]);

          if (isMounted) {
            setProfile(userProfile);
            setLibrary(userLib);
          }
        } else if (DEV_BYPASS_AUTH && isMounted) {
          setSession({ user: DEV_MOCK_USER, access_token: 'dev-token' });
          setUser(DEV_MOCK_USER);
          setProfile(DEV_MOCK_PROFILE);
          setLibrary(DEV_MOCK_LIBRARY);
        }
      } catch (err) {
        console.log('Error initializing auth:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    initAuth();

    // Escuchar cambios de sesión desde Supabase Auth
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        if (!isMounted) return;

        setSession(newSession);
        setUser(newSession?.user || null);

        if (newSession?.user) {
          const [userProfile, userLib] = await Promise.all([
            authService.getProfile(),
            authService.ensureUserLibrary(),
          ]);
          if (isMounted) {
            setProfile(userProfile);
            setLibrary(userLib);
          }
        } else {
          setProfile(null);
          setLibrary(null);
        }
      }
    );

    // Escuchar eventos reactivos del eventBus
    const unsubscribeAuth = eventBus.on(EVENTS.AUTH_STATE_CHANGED, data => {
      if (!isMounted) return;
      setSession(data.session);
      setUser(data.user);
      if (data.library) setLibrary(data.library);
    });

    const unsubscribeLib = eventBus.on(EVENTS.LIBRARY_CHANGED, libData => {
      if (!isMounted) return;
      setLibrary(libData);
    });

    return () => {
      isMounted = false;
      authListener.subscription?.unsubscribe();
      unsubscribeAuth();
      unsubscribeLib();
    };
  }, []);

  const signIn = async (email, password) => {
    return authService.signIn(email, password);
  };

  const signUp = async (email, password, displayName) => {
    return authService.signUp(email, password, displayName);
  };

  const signOut = async () => {
    return authService.signOut();
  };

  const refreshLibrary = async () => {
    const updated = await authService.ensureUserLibrary();
    setLibrary(updated);
    return updated;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        library,
        loading,
        signIn,
        signUp,
        signOut,
        refreshLibrary,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;

