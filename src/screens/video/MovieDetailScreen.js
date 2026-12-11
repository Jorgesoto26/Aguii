// src/screens/video/MovieDetailScreen.js
// Pantalla de Detalle de Película (Zenda Dark Glassmorphism)

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import { getDbConnection } from '../../database/db';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

const { width } = Dimensions.get('window');
const POSTER_WIDTH = width * 0.44;
const POSTER_HEIGHT = POSTER_WIDTH * 1.5;

export default function MovieDetailScreen({ route, navigation }) {
  const { movie: initialMovie, movieId } = route.params || {};

  const [movie, setMovie] = useState(initialMovie || {});
  const [isFavorite, setIsFavorite] = useState(Boolean(initialMovie?.is_favorite));

  // Cargar película por ID si no vino el objeto completo
  useEffect(() => {
    if (!movie?.id && movieId) {
      getDbConnection().then(async db => {
        const rows = await db.executeSql('SELECT * FROM local_movies WHERE id = ?', [movieId]);
        if (rows[0]?.rows?.length > 0) {
          const loaded = rows[0].rows.item(0);
          setMovie(loaded);
          setIsFavorite(Boolean(loaded.is_favorite));
        }
      });
    }
  }, [movie?.id, movieId]);

  const formatDuration = minutes => {
    if (!minutes) return null;
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins} min`;
  };

  const handleToggleFavorite = async () => {
    try {
      const newFav = !isFavorite;
      setIsFavorite(newFav);

      const db = await getDbConnection();
      await db.executeSql('UPDATE local_movies SET is_favorite = ? WHERE id = ?', [
        newFav ? 1 : 0,
        movie.id,
      ]);
    } catch (err) {
      console.log('Error alternando favorito película:', err);
    }
  };

  const handlePlayMovie = (resume = false) => {
    const resumePosition = resume && movie.last_position_ms ? movie.last_position_ms : 0;
    navigation.navigate('VideoPlayer', {
      mediaItemId: movie.id,
      title: movie.title,
      type: 'movie',
      initialPositionMs: resumePosition,
    });
  };

  const hasResume = movie.last_position_ms && movie.last_position_ms > 10000 && (movie.playback_progress || 0) < 0.95;
  const resumeMinutes = hasResume ? Math.floor(movie.last_position_ms / 60000) : 0;

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Encabezado con botón volver */}
        <View style={styles.navHeader}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            activeOpacity={0.7}
            style={styles.backButton}
          >
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {movie.title || 'Detalle de Película'}
          </Text>
          <TouchableOpacity
            onPress={handleToggleFavorite}
            activeOpacity={0.7}
            style={styles.favButton}
          >
            <Text style={[styles.favIcon, isFavorite && styles.favIconActive]}>
              {isFavorite ? '♥' : '♡'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Bloque Póster e Información Principal */}
        <View style={styles.heroSection}>
          <View style={styles.posterContainer}>
            {movie.poster_path ? (
              <Image source={{ uri: movie.poster_path }} style={styles.poster} resizeMode="cover" />
            ) : (
              <View style={[styles.poster, styles.placeholderBox]}>
                <Text style={styles.placeholderIcon}>🎬</Text>
              </View>
            )}
          </View>

          <View style={styles.heroInfo}>
            <Text style={styles.movieTitle}>{movie.title}</Text>

            <View style={styles.metaRow}>
              {movie.release_year ? (
                <View style={styles.tagBadge}>
                  <Text style={styles.tagText}>{movie.release_year}</Text>
                </View>
              ) : null}

              {movie.duration_minutes ? (
                <View style={styles.tagBadge}>
                  <Text style={styles.tagText}>{formatDuration(movie.duration_minutes)}</Text>
                </View>
              ) : null}

              <View style={styles.tagBadge}>
                <Text style={styles.tagText}>HD</Text>
              </View>
            </View>

            {/* Acciones de Reproducción */}
            <View style={styles.actionButtonsCol}>
              {hasResume ? (
                <>
                  <TouchableOpacity
                    style={styles.primaryPlayButton}
                    onPress={() => handlePlayMovie(true)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.playIcon}>▶</Text>
                    <Text style={styles.primaryPlayText}>Continuar ({resumeMinutes} min)</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryPlayButton}
                    onPress={() => handlePlayMovie(false)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.secondaryPlayText}>Reiniciar desde el inicio</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={styles.primaryPlayButton}
                  onPress={() => handlePlayMovie(false)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.playIcon}>▶</Text>
                  <Text style={styles.primaryPlayText}>Ver Película</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Sinopsis / Descripción */}
        <GlassCard style={styles.synopsisCard}>
          <Text style={styles.cardHeaderTitle}>Sinopsis</Text>
          <Text style={styles.overviewText}>
            {movie.overview ||
              'Esta película forma parte de tu videoteca personal en Google Drive, sincronizada y lista para reproducir en streaming de alta calidad.'}
          </Text>
        </GlassCard>

        {/* Detalles Técnicos */}
        <GlassCard style={styles.detailsCard}>
          <Text style={styles.cardHeaderTitle}>Información del Archivo</Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Plataforma</Text>
            <Text style={styles.detailValue}>Google Drive Direct Streaming</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Calidad</Text>
            <Text style={styles.detailValue}>1080p FHD (HTTP Range)</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Audio</Text>
            <Text style={styles.detailValue}>Estéreo / Envolvente Nativo</Text>
          </View>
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
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xxl + 80,
  },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: SPACING.md,
    fontSize: FONTS.sizes.md,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  favButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favIcon: {
    fontSize: 22,
    color: COLORS.textMuted,
  },
  favIconActive: {
    color: COLORS.brandRed,
  },
  heroSection: {
    flexDirection: 'row',
    marginVertical: SPACING.md,
  },
  posterContainer: {
    width: POSTER_WIDTH,
    height: POSTER_HEIGHT,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  placeholderBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  placeholderIcon: {
    fontSize: 48,
  },
  heroInfo: {
    flex: 1,
    marginLeft: SPACING.md,
    justifyContent: 'space-between',
  },
  movieTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '900',
    color: COLORS.textPrimary,
    lineHeight: 24,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginVertical: SPACING.sm,
  },
  tagBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  tagText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    fontWeight: '700',
  },
  actionButtonsCol: {
    gap: SPACING.xs + 2,
  },
  primaryPlayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandRed,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.md,
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  playIcon: {
    color: COLORS.textPrimary,
    fontSize: 14,
    marginRight: 6,
  },
  primaryPlayText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm,
    fontWeight: '800',
  },
  secondaryPlayButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  secondaryPlayText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
  },
  synopsisCard: {
    marginTop: SPACING.md,
    padding: SPACING.md,
  },
  cardHeaderTitle: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  overviewText: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  detailsCard: {
    marginTop: SPACING.md,
    padding: SPACING.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  detailLabel: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
  },
  detailValue: {
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
});
