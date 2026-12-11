// src/screens/settings/DriveSyncScreen.js
// Pantalla de Vinculación y Sincronización de Google Drive (ADR-001 & ADR-002)

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import { useAuth } from '../../context/AuthContext';
import { driveService } from '../../services/driveService';
import { googleAuthService } from '../../services/googleAuthService';
import { mediaSyncService } from '../../services/mediaSyncService';
import { videoDriveService } from '../../services/videoDriveService';
import { videoSyncService } from '../../services/videoSyncService';
import { eventBus, EVENTS } from '../../utils/eventBus';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

export default function DriveSyncScreen({ navigation }) {
  const { library } = useAuth();

  const [accessToken, setAccessToken] = useState('');
  const [googleUser, setGoogleUser] = useState(null);
  const [validating, setValidating] = useState(false);
  const [showManualToken, setShowManualToken] = useState(false);

  const [rootFolderName, setRootFolderName] = useState('Media');
  const [targetFolder, setTargetFolder] = useState(null);
  const [searchingFolder, setSearchingFolder] = useState(false);

  // Estados de escaneo y sincronización
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({
    percent: 0,
    message: '',
    scanned: 0,
    inserted: 0,
  });

  // Escuchar eventos reactivos de escaneo
  useEffect(() => {
    const unsub = eventBus.on(EVENTS.DRIVE_SCAN_PROGRESS, data => {
      setScanProgress(prev => ({
        ...prev,
        scanned: data.scanned || prev.scanned,
        message: data.status === 'escaneando' ? `Escaneando pistas (${data.scanned})...` : prev.message,
      }));
    });

    // Inicializar Google Sign-In
    googleAuthService.configure();
    googleAuthService.getStoredGoogleUser().then(u => {
      if (u) setGoogleUser(u);
    });

    // Cargar token previamente guardado y buscar carpeta raíz automáticamente
    driveService.getAccessToken().then(tok => {
      if (tok) {
        setAccessToken(tok);
        driveService.validateToken(tok).then(res => {
          if (res?.valid && res?.user) {
            setGoogleUser(res.user);
          }
        });
        driveService.findFolderByName(rootFolderName.trim(), tok).then(folders => {
          if (folders && folders.length > 0) {
            setTargetFolder(folders[0]);
          }
        });
      }
    });

    return unsub;
  }, [rootFolderName]);

  const handleGoogleSignIn = async () => {
    try {
      setValidating(true);
      const res = await googleAuthService.signIn();

      if (res.success && res.accessToken) {
        setAccessToken(res.accessToken);
        setGoogleUser(res.user);
        Alert.alert(
          'Google Conectado',
          `Se ha vinculado la cuenta: ${res.user?.email || res.user?.emailAddress || 'Google'}`
        );
        handleFindRootFolder(res.accessToken);
      } else if (res.error) {
        Alert.alert('Google Sign-In', res.error);
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Error al conectar con Google.');
    } finally {
      setValidating(false);
    }
  };

  const handleValidateToken = async () => {
    if (!accessToken.trim()) {
      Alert.alert('Atención', 'Por favor ingresa un token de acceso OAuth de Google.');
      return;
    }

    try {
      setValidating(true);
      const res = await driveService.validateToken(accessToken.trim());

      if (res.valid) {
        await driveService.saveAccessToken(accessToken.trim());
        setGoogleUser(res.user);
        Alert.alert('Conectado', `Cuenta de Google verificada: ${res.user?.emailAddress || 'Conectado'}`);
        // Buscar automáticamente la carpeta raíz
        handleFindRootFolder(accessToken.trim());
      } else {
        Alert.alert('Error de validación', res.error || 'El token ingresado no es válido o ha expirado.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Error al validar el token de Google.');
    } finally {
      setValidating(false);
    }
  };

  const handleFindRootFolder = async (tokenToUse = accessToken) => {
    try {
      setSearchingFolder(true);
      const folders = await driveService.findFolderByName(rootFolderName.trim(), tokenToUse);

      if (folders.length > 0) {
        setTargetFolder(folders[0]);
      } else {
        setTargetFolder(null);
        Alert.alert(
          'Carpeta no encontrada',
          `No se encontró una carpeta llamada '${rootFolderName}' en tu Google Drive. Asegúrate de crearla con la estructura 'Musica/[Artista]/[Álbum]/'.`
        );
      }
    } catch (err) {
      Alert.alert('Error buscando carpeta', err.message);
    } finally {
      setSearchingFolder(false);
    }
  };

  const ensureDriveConnection = async (folderToUse = targetFolder) => {
    const activeLibId = library?.library_id || library?.id || '00000000-0000-0000-0000-000000000001';
    return await mediaSyncService.registerDriveConnection(
      activeLibId,
      folderToUse.id,
      folderToUse.name,
      googleUser?.emailAddress || 'usuario_drive'
    );
  };

  const executeSync = async (mode = 'all') => {
    let currentFolder = targetFolder;
    if (!currentFolder?.id && accessToken) {
      const folders = await driveService.findFolderByName(rootFolderName.trim(), accessToken);
      if (folders.length > 0) {
        currentFolder = folders[0];
        setTargetFolder(folders[0]);
      }
    }

    if (!currentFolder?.id) {
      Alert.alert(
        'Atención',
        'Primero localiza la carpeta raíz de medios en Drive (presiona "Buscar Carpeta" o verifica el nombre).'
      );
      return;
    }

    const activeLibId = library?.library_id || library?.id || '00000000-0000-0000-0000-000000000001';

    try {
      setIsScanning(true);
      setScanProgress({ percent: 0, message: 'Preparando conexión...', scanned: 0, inserted: 0 });

      const driveConn = await ensureDriveConnection(currentFolder);
      let totalInserted = 0;
      let summaryText = '';

      // 1. MÚSICA
      if (mode === 'all' || mode === 'music') {
        setScanProgress({ percent: 0, message: 'Buscando subcarpeta "Music" / "Musica"...', scanned: 0, inserted: 0 });
        let musicFolderId = currentFolder.id;
        const musicCandidates = ['Music', 'Musica', 'Música', 'music', 'musica'];
        for (const name of musicCandidates) {
          const found = await driveService.findFolderByName(name, accessToken, currentFolder.id);
          if (found.length > 0) {
            musicFolderId = found[0].id;
            break;
          }
        }

        const tracks = await driveService.scanMusicHierarchy(
          musicFolderId,
          accessToken,
          progress => {
            setScanProgress(prev => ({
              ...prev,
              message: progress.message || prev.message,
              scanned: progress.scanned || prev.scanned,
            }));
          }
        );

        if (tracks.length > 0) {
          const res = await mediaSyncService.syncTracksToDatabase(
            activeLibId,
            driveConn.id,
            tracks,
            progress => {
              setScanProgress(prev => ({
                ...prev,
                percent: progress.percent,
                message: `[Música] ${progress.message}`,
                inserted: progress.current,
              }));
            }
          );
          totalInserted += res.inserted;
          summaryText += `🎵 ${res.inserted} pistas de música\n`;
        }
      }

      // 2. PELÍCULAS
      if (mode === 'all' || mode === 'movies') {
        setScanProgress({ percent: 0, message: 'Buscando subcarpeta "Movies" / "Peliculas"...', scanned: 0, inserted: 0 });
        let moviesFolderId = currentFolder.id;
        const moviesCandidates = ['Movies', 'Peliculas', 'Películas', 'movies', 'peliculas'];
        for (const name of moviesCandidates) {
          const found = await driveService.findFolderByName(name, accessToken, currentFolder.id);
          if (found.length > 0) {
            moviesFolderId = found[0].id;
            break;
          }
        }

        const movies = await videoDriveService.scanMoviesHierarchy(
          moviesFolderId,
          accessToken,
          progress => {
            setScanProgress(prev => ({
              ...prev,
              message: progress.message || prev.message,
              scanned: progress.current || prev.scanned,
            }));
          }
        );

        if (movies.length > 0) {
          const res = await videoSyncService.syncMoviesToDatabase(
            activeLibId,
            driveConn.id,
            movies,
            progress => {
              setScanProgress(prev => ({
                ...prev,
                percent: progress.percent,
                message: `[Películas] ${progress.message}`,
                inserted: progress.current,
              }));
            }
          );
          totalInserted += res.inserted;
          summaryText += `🎬 ${res.inserted} películas\n`;
        }
      }

      // 3. SERIES
      if (mode === 'all' || mode === 'series') {
        setScanProgress({ percent: 0, message: 'Buscando subcarpeta "Series"...', scanned: 0, inserted: 0 });
        let seriesFolderId = currentFolder.id;
        const seriesCandidates = ['Series', 'TV Shows', 'TV', 'series'];
        for (const name of seriesCandidates) {
          const found = await driveService.findFolderByName(name, accessToken, currentFolder.id);
          if (found.length > 0) {
            seriesFolderId = found[0].id;
            break;
          }
        }

        const seriesList = await videoDriveService.scanSeriesHierarchy(
          seriesFolderId,
          accessToken,
          progress => {
            setScanProgress(prev => ({
              ...prev,
              message: progress.message || prev.message,
              scanned: progress.current || prev.scanned,
            }));
          }
        );

        if (seriesList.length > 0) {
          const res = await videoSyncService.syncSeriesToDatabase(
            activeLibId,
            driveConn.id,
            seriesList,
            progress => {
              setScanProgress(prev => ({
                ...prev,
                percent: progress.percent,
                message: `[Series] ${progress.message}`,
                inserted: progress.current,
              }));
            }
          );
          totalInserted += res.inserted;
          summaryText += `📺 ${res.inserted} episodios de series\n`;
        }
      }

      if (totalInserted === 0 && summaryText === '') {
        Alert.alert('Aviso', 'No se encontraron archivos en las carpetas correspondientes.');
      } else {
        Alert.alert('¡Sincronización completada!', `Resultados indexados con éxito:\n\n${summaryText}`);
      }
    } catch (err) {
      Alert.alert('Error durante la sincronización', err.message || 'Ocurrió un error inesperado.');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Encabezado con botón volver */}
        <View style={styles.navHeader}>
          <TouchableOpacity onPress={() => navigation.goBack()} activeOpacity={0.7} style={styles.backButton}>
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Conexión Google Drive</Text>
        </View>

        {/* Tarjeta 1: Cuenta y Token de Acceso */}
        <GlassCard style={styles.card} variant={googleUser ? 'highlight' : 'default'}>
          <Text style={styles.cardSectionTitle}>1. Conectar cuenta de Google</Text>
          <Text style={styles.cardDescription}>
            Vincula tu cuenta de Google con un solo toque para habilitar el streaming nativo y sincronizar tu colección multimedia.
          </Text>

          {/* Botón Principal: Conectar con Google (Nativo) */}
          <TouchableOpacity
            style={[styles.googleSignInButton, validating && styles.buttonDisabled]}
            onPress={handleGoogleSignIn}
            disabled={validating || isScanning}
            activeOpacity={0.85}
          >
            {validating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <View style={styles.googleButtonContent}>
                <View style={styles.googleIconCircle}>
                  <Text style={styles.googleIconLetter}>G</Text>
                </View>
                <Text style={styles.googleSignInText}>
                  {googleUser ? 'Cambiar cuenta de Google' : 'Conectar con Google'}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {googleUser && (
            <View style={styles.verifiedBox}>
              <Text style={styles.verifiedText}>
                ✓ Conectado: {googleUser.displayName || googleUser.name || 'Usuario Google'} ({googleUser.emailAddress || googleUser.email})
              </Text>
            </View>
          )}

          {/* Opción de entrada manual de token */}
          <TouchableOpacity
            onPress={() => setShowManualToken(!showManualToken)}
            style={styles.toggleManualButton}
            activeOpacity={0.7}
          >
            <Text style={styles.toggleManualText}>
              {showManualToken
                ? '▲ Ocultar entrada manual de token'
                : '▼ Ingresar token manualmente (avanzado)'}
            </Text>
          </TouchableOpacity>

          {showManualToken && (
            <View style={styles.manualTokenSection}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Access Token de Google</Text>
                <TextInput
                  style={[styles.input, styles.tokenInput]}
                  placeholder="ya29.a0AfH6SM..."
                  placeholderTextColor={COLORS.textMuted}
                  value={accessToken}
                  onChangeText={setAccessToken}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <TouchableOpacity
                style={[styles.actionButton, validating && styles.buttonDisabled]}
                onPress={handleValidateToken}
                disabled={validating || isScanning}
                activeOpacity={0.85}
              >
                {validating ? (
                  <ActivityIndicator color={COLORS.textPrimary} />
                ) : (
                  <Text style={styles.actionButtonText}>
                    {googleUser ? '✓ Cuenta Verificada' : 'Validar Token Manual'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </GlassCard>

        {/* Tarjeta 2: Carpeta Raíz de Medios */}
        <GlassCard style={styles.card}>
          <Text style={styles.cardSectionTitle}>2. Carpeta Raíz en Google Drive</Text>
          <Text style={styles.cardDescription}>
            Convención Zenda (ADR-002): Subcarpetas 'Musica/', 'Peliculas/' y 'Series/'.
          </Text>

          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.folderInput]}
              placeholder="Nombre de la carpeta (ej. Media)"
              placeholderTextColor={COLORS.textMuted}
              value={rootFolderName}
              onChangeText={setRootFolderName}
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={styles.searchFolderButton}
              onPress={() => handleFindRootFolder()}
              disabled={searchingFolder || !accessToken || isScanning}
              activeOpacity={0.8}
            >
              {searchingFolder ? (
                <ActivityIndicator color={COLORS.textPrimary} size="small" />
              ) : (
                <Text style={styles.searchFolderText}>Buscar</Text>
              )}
            </TouchableOpacity>
          </View>

          {targetFolder ? (
            <View style={styles.folderFoundBox}>
              <Text style={styles.folderFoundText}>
                📁 Carpeta detectada: <Text style={styles.folderBold}>{targetFolder.name}</Text>
              </Text>
            </View>
          ) : null}
        </GlassCard>

        {/* Tarjeta 3: Iniciar Escaneo y Barra de Progreso */}
        <GlassCard style={styles.card} variant="highlight">
          <Text style={styles.cardSectionTitle}>3. Escanear y Poblar Catálogo</Text>
          <Text style={styles.cardDescription}>
            Descubre música, películas y series y los registra transaccionalmente en Supabase y SQLite.
          </Text>

          {isScanning ? (
            <View style={styles.progressContainer}>
              <ActivityIndicator color={COLORS.brandRed} size="large" style={{ marginBottom: SPACING.md }} />
              <View style={styles.progressBarBackground}>
                <View style={[styles.progressBarFill, { width: `${scanProgress.percent}%` }]} />
              </View>
              <Text style={styles.progressPercent}>{scanProgress.percent}%</Text>
              <Text style={styles.progressMessage}>{scanProgress.message}</Text>
            </View>
          ) : (
            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={[
                  styles.syncButton,
                  (!targetFolder || isScanning) && styles.buttonDisabled,
                ]}
                onPress={() => executeSync('all')}
                disabled={!targetFolder || isScanning}
                activeOpacity={0.85}
              >
                <Text style={styles.syncButtonText}>🚀 Sincronizar Todo</Text>
              </TouchableOpacity>

              <View style={styles.subActionsRow}>
                <TouchableOpacity
                  style={[
                    styles.subActionButton,
                    (!targetFolder || isScanning) && styles.buttonDisabled,
                  ]}
                  onPress={() => executeSync('music')}
                  disabled={!targetFolder || isScanning}
                  activeOpacity={0.8}
                >
                  <Text style={styles.subActionIcon}>🎵</Text>
                  <Text style={styles.subActionText}>Música</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.subActionButton,
                    (!targetFolder || isScanning) && styles.buttonDisabled,
                  ]}
                  onPress={() => executeSync('movies')}
                  disabled={!targetFolder || isScanning}
                  activeOpacity={0.8}
                >
                  <Text style={styles.subActionIcon}>🎬</Text>
                  <Text style={styles.subActionText}>Películas</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.subActionButton,
                    (!targetFolder || isScanning) && styles.buttonDisabled,
                  ]}
                  onPress={() => executeSync('series')}
                  disabled={!targetFolder || isScanning}
                  activeOpacity={0.8}
                >
                  <Text style={styles.subActionIcon}>📺</Text>
                  <Text style={styles.subActionText}>Series</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>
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
    paddingBottom: SPACING.xxl,
  },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  backIcon: {
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  headerTitle: {
    fontSize: FONTS.sizes.xl,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  card: {
    marginBottom: SPACING.md,
  },
  cardSectionTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  cardDescription: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: SPACING.md,
  },
  inputLabel: {
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
  },
  tokenInput: {
    height: 72,
  },
  folderInput: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  folderBold: {
    fontWeight: '700',
  },
  actionButton: {
    backgroundColor: COLORS.brandRed,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  verifiedBox: {
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  verifiedText: {
    color: COLORS.success,
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchFolderButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: SPACING.md,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  searchFolderText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
  },
  googleSignInButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
    marginBottom: SPACING.sm,
  },
  googleButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconCircle: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    backgroundColor: '#4285F4',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  googleIconLetter: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
  },
  googleSignInText: {
    color: '#1F2937',
    fontSize: FONTS.sizes.sm + 1,
    fontWeight: '700',
  },
  toggleManualButton: {
    alignItems: 'center',
    paddingVertical: SPACING.xs + 2,
    marginTop: SPACING.xs,
  },
  toggleManualText: {
    color: COLORS.textMuted,
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
  },
  manualTokenSection: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.glassBorder,
  },
  folderFoundBox: {
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  folderFoundText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.xs,
  },
  progressContainer: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  progressBarBackground: {
    width: '100%',
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.brandRed,
  },
  progressPercent: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.lg,
    fontWeight: '800',
    marginTop: SPACING.sm,
  },
  progressMessage: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
  syncButton: {
    backgroundColor: COLORS.brandRed,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
  },
  actionsContainer: {
    width: '100%',
  },
  subActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    gap: SPACING.xs,
  },
  subActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  subActionIcon: {
    fontSize: 14,
    marginRight: 4,
  },
  subActionText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
  },
});

