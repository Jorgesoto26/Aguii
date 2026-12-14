// src/screens/settings/SettingsScreen.js
// Pantalla de Ajustes Dark Glassmorphic (Fiel a DiseñoAjustes.png)

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import { useAuth } from '../../context/AuthContext';
import { driveService } from '../../services/driveService';
import { googleAuthService } from '../../services/googleAuthService';
import { promptBatteryOptimizationSettings } from '../../utils/batteryOptimization';
import { RADIO_ONLY_MODE } from '../../config/env';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

export default function SettingsScreen({ navigation }) {
  const { user, profile, library, signOut } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [hasDriveToken, setHasDriveToken] = useState(false);
  const [googleUser, setGoogleUser] = useState(null);

  useEffect(() => {
    driveService.getAccessToken().then(token => {
      setHasDriveToken(!!token);
    });
    googleAuthService.getStoredGoogleUser().then(gu => {
      if (gu) setGoogleUser(gu);
    });
  }, []);

  const handleSignOut = () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Estás seguro de que deseas salir de tu cuenta?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cerrar sesión',
          style: 'destructive',
          onPress: async () => {
            setLoggingOut(true);
            await signOut();
          },
        },
      ]
    );
  };

  const initialLetter = (
    profile?.display_name ||
    user?.email ||
    'D'
  ).charAt(0).toUpperCase();

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Encabezado */}
        <View style={styles.header}>
          <Text style={styles.title}>Ajustes</Text>
        </View>

        {/* Tarjeta de Perfil y Google Drive (ocultos en modo Radio Pública sin cuenta) */}
        {!RADIO_ONLY_MODE && (
          <>
            <GlassCard style={styles.card}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initialLetter}</Text>
                </View>
                <View style={styles.profileDetails}>
                  <Text style={styles.profileName}>
                    {profile?.display_name || 'Usuario'}
                  </Text>
                  <Text style={styles.profileEmail}>
                    {user?.email || 'desarrollo@aguii.app'}
                  </Text>
                </View>
              </View>
            </GlassCard>

            <Text style={styles.sectionHeader}>ALMACENAMIENTO MULTIMEDIA</Text>
            <GlassCard style={styles.card}>
              <View style={styles.driveRow}>
                <View style={styles.driveIconBox}>
                  <Text style={styles.driveIcon}>▲</Text>
                </View>
                <View style={styles.driveDetails}>
                  <Text style={styles.driveTitle}>Google Drive</Text>
                  <Text style={styles.driveStatus}>
                    {googleUser
                      ? `Conectado como ${googleUser.email || googleUser.emailAddress}`
                      : hasDriveToken
                        ? 'Conectado • Sincronización activa'
                        : 'Pendiente de vincular'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.connectButton}
                onPress={() => navigation.navigate('DriveSync')}
                activeOpacity={0.8}
              >
                <Text style={styles.connectButtonText}>Gestionar conexión con Google Drive</Text>
              </TouchableOpacity>
            </GlassCard>
          </>
        )}

        {RADIO_ONLY_MODE && (
          <>
            <Text style={styles.sectionHeader}>RADIO COLOMBIA</Text>
            <GlassCard style={styles.card}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Acceso</Text>
                <Text style={styles.infoValue}>Libre • Sin cuenta</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Favoritas</Text>
                <Text style={styles.infoValue}>Guardadas en el dispositivo</Text>
              </View>
            </GlassCard>
          </>
        )}

        {/* Sección: Reproducción en Segundo Plano */}
        <Text style={styles.sectionHeader}>REPRODUCCIÓN Y BATERÍA</Text>
        <GlassCard style={styles.card}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Audio con pantalla apagada</Text>
            <Text style={styles.infoValue}>Activo (Background)</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Pausar al sonar otra app</Text>
            <Text style={styles.infoValue}>Automático</Text>
          </View>
          <TouchableOpacity
            style={[styles.connectButton, { marginTop: SPACING.md }]}
            onPress={promptBatteryOptimizationSettings}
            activeOpacity={0.8}
          >
            <Text style={styles.connectButtonText}>
              🔋 Desactivar optimización de batería
            </Text>
          </TouchableOpacity>
        </GlassCard>

        {/* Sección: Información de la Biblioteca y Cerrar Sesión (ocultos en modo Radio Pública) */}
        {!RADIO_ONLY_MODE && (
          <>
            <Text style={styles.sectionHeader}>BIBLIOTECA ACTIVA</Text>
            <GlassCard style={styles.card}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Nombre</Text>
                <Text style={styles.infoValue}>{library?.name || 'Mi Biblioteca'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Rol</Text>
                <Text style={styles.infoValue}>
                  {library?.role?.toUpperCase() || 'PROPIETARIO'}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>ID de Catálogo</Text>
                <Text style={styles.infoValue} numberOfLines={1} ellipsizeMode="middle">
                  {library?.library_id || 'Auto-generado'}
                </Text>
              </View>
            </GlassCard>

            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleSignOut}
              disabled={loggingOut}
              activeOpacity={0.8}
            >
              <Text style={styles.logoutButtonText}>
                {loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
              </Text>
            </TouchableOpacity>
          </>
        )}

        {/* Pie de página con versión Zenda */}
        <Text style={styles.versionText}>Agüií v0.0.1 – Homenaje a Avril</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl + 40,
  },
  header: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
  },
  title: {
    fontSize: FONTS.sizes.hero,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  card: {
    marginBottom: SPACING.md,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandCoral,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
  },
  profileDetails: {
    marginLeft: SPACING.md,
    flex: 1,
  },
  profileName: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.lg,
    fontWeight: '700',
  },
  profileEmail: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.sm,
    marginTop: 3,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
    paddingLeft: SPACING.xs,
  },
  driveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  driveIconBox: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driveIcon: {
    fontSize: 22,
    color: '#FFD043', // Google drive iconic amber/yellow triangle
  },
  driveDetails: {
    marginLeft: SPACING.md,
    flex: 1,
  },
  driveTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  driveStatus: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  connectButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.xs + 2,
  },
  infoLabel: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.sm,
  },
  infoValue: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '600',
    maxWidth: '60%',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: SPACING.sm,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: 'rgba(255, 94, 87, 0.40)',
    backgroundColor: 'rgba(255, 94, 87, 0.08)',
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.lg,
  },
  logoutButtonText: {
    color: COLORS.brandCoral,
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
  },
  versionText: {
    color: COLORS.textMuted,
    fontSize: FONTS.sizes.xs,
    textAlign: 'center',
    marginTop: SPACING.xl,
  },
});


