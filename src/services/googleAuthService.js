// src/services/googleAuthService.js
// Servicio oficial de autenticación nativa con Google Sign-In y permisos de Google Drive

import {
  GoogleSignin,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GOOGLE_WEB_CLIENT_ID } from '../config/env';
import { driveService } from './driveService';

export const DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const STORAGE_GOOGLE_USER_KEY = '@aguii_google_user';

export const googleAuthService = {
  /**
   * Configura Google Sign-In con los permisos necesarios para Google Drive
   */
  configure() {
    try {
      const config = {
        scopes: [DRIVE_READONLY_SCOPE],
      };
      if (GOOGLE_WEB_CLIENT_ID && GOOGLE_WEB_CLIENT_ID.trim()) {
        config.webClientId = GOOGLE_WEB_CLIENT_ID.trim();
      }
      GoogleSignin.configure(config);
    } catch (err) {
      console.log('Error configurando GoogleSignin:', err);
    }
  },

  /**
   * Inicia sesión nativa con Google en el dispositivo
   */
  async signIn() {
    this.configure();

    try {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });

      // Abre el selector nativo de cuentas de Android
      const signInResult = await GoogleSignin.signIn();

      // En versiones recientes de @react-native-google-signin/google-signin:
      // el resultado contiene { data: { user, idToken }, type: 'success' } o directamente { user, idToken }
      const userInfo = signInResult?.data?.user || signInResult?.user || signInResult;

      // Obtener tokens de acceso para la API de Google Drive
      const tokens = await GoogleSignin.getTokens();
      const accessToken = tokens?.accessToken;

      if (accessToken) {
        await driveService.saveAccessToken(accessToken);
      }

      if (userInfo) {
        await AsyncStorage.setItem(
          STORAGE_GOOGLE_USER_KEY,
          JSON.stringify(userInfo)
        );
      }

      return {
        success: true,
        user: userInfo,
        accessToken,
      };
    } catch (error) {
      console.log('googleAuthService.signIn error:', error);

      let errorMessage = 'No se pudo completar el inicio de sesión con Google.';
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        errorMessage = 'Inicio de sesión cancelado por el usuario.';
      } else if (error.code === statusCodes.IN_PROGRESS) {
        errorMessage = 'El inicio de sesión ya está en curso.';
      } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        errorMessage = 'Google Play Services no está disponible en este dispositivo.';
      } else if (
        error.code === '10' ||
        error.code === 10 ||
        (error.message && error.message.includes('DEVELOPER_ERROR'))
      ) {
        errorMessage =
          'Error de configuración (DEVELOPER_ERROR 10): Verifica que en Google Cloud Console hayas creado el ID de cliente de tipo "Aplicación web" (y no solo Android) y que tu correo esté en "Usuarios de prueba".';
      } else if (error.message) {
        errorMessage = error.message;
      }

      return {
        success: false,
        error: errorMessage,
        code: error.code,
      };
    }
  },

  /**
   * Obtiene el token de acceso actual o lo renueva si expiró
   */
  async getFreshAccessToken() {
    this.configure();

    try {
      const isSignedIn = await GoogleSignin.hasPreviousSignIn();
      if (isSignedIn) {
        const tokens = await GoogleSignin.getTokens();
        if (tokens?.accessToken) {
          await driveService.saveAccessToken(tokens.accessToken);
          return tokens.accessToken;
        }
      }
    } catch (err) {
      console.log('Error renovando token con GoogleSignin:', err);
    }

    // Fallback al token persistido en almacenamiento local
    return await driveService.getAccessToken();
  },

  /**
   * Obtiene los datos del usuario de Google guardados localmente
   */
  async getStoredGoogleUser() {
    try {
      const data = await AsyncStorage.getItem(STORAGE_GOOGLE_USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  /**
   * Cierra la sesión de Google y remueve tokens
   */
  async signOut() {
    this.configure();

    try {
      await GoogleSignin.signOut();
      await driveService.saveAccessToken(null);
      await AsyncStorage.removeItem(STORAGE_GOOGLE_USER_KEY);
      return true;
    } catch (err) {
      console.log('googleAuthService.signOut error:', err);
      return false;
    }
  },
};

export default googleAuthService;

