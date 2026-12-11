// src/screens/video/SeriesDetailScreen.js
// Pantalla de Detalle de Serie de TV con selector de Temporadas y Episodios (Zenda)

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import { videoService } from '../../services/videoService';
import { getDbConnection } from '../../database/db';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

const { width } = Dimensions.get('window');
const POSTER_WIDTH = width * 0.36;
const POSTER_HEIGHT = POSTER_WIDTH * 1.5;

export default function SeriesDetailScreen({ route, navigation }) {
  const { series: initialSeries, seriesId } = route.params || {};

  const [series, setSeries] = useState(initialSeries || {});
  const [seasons, setSeasons] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [isFavorite, setIsFavorite] = useState(Boolean(initialSeries?.is_favorite));

  // Cargar serie por ID si no vino el objeto completo
  useEffect(() => {
    if (!series?.id && seriesId) {
      getDbConnection().then(async db => {
        const rows = await db.executeSql('SELECT * FROM local_series WHERE id = ?', [seriesId]);
        if (rows[0]?.rows?.length > 0) {
          setSeries(rows[0].rows.item(0));
        }
      });
    }
  }, [series?.id, seriesId]);

  // Cargar temporadas
  const loadSeasons = useCallback(async targetSeriesId => {
    if (!targetSeriesId) return;
    try {
      const res = await videoService.getSeasons(targetSeriesId);
      setSeasons(res || []);
      if (res && res.length > 0) {
        setSelectedSeason(res[0]);
      }
    } catch (err) {
      console.log('Error cargando temporadas:', err);
    }
  }, []);

  // Cargar episodios de la temporada seleccionada
  const loadEpisodes = useCallback(async seasonId => {
    if (!seasonId) return;
    try {
      setLoadingEpisodes(true);
      const res = await videoService.getEpisodes(seasonId);
      setEpisodes(res || []);
    } catch (err) {
      console.log('Error cargando episodios:', err);
    } finally {
      setLoadingEpisodes(false);
    }
  }, []);

  useEffect(() => {
    if (series?.id) {
      loadSeasons(series.id);
    }
  }, [series?.id, loadSeasons]);

  useEffect(() => {
    if (selectedSeason?.id) {
      loadEpisodes(selectedSeason.id);
    }
  }, [selectedSeason?.id, loadEpisodes]);

  const handleToggleFavorite = async () => {
    try {
      const newFav = !isFavorite;
      setIsFavorite(newFav);

      const db = await getDbConnection();
      await db.executeSql('UPDATE local_series SET is_favorite = ? WHERE id = ?', [
        newFav ? 1 : 0,
        series.id,
      ]);
    } catch (err) {
      console.log('Error alternando favorito serie:', err);
    }
  };

  const handlePlayEpisode = episode => {
    const resumePosition = episode.last_position_ms || 0;
    const epDisplayTitle = `${series.title} - T${episode.season_number}E${episode.episode_number}: ${episode.title}`;

    navigation.navigate('VideoPlayer', {
      mediaItemId: episode.id,
      title: epDisplayTitle,
      type: 'episode',
      initialPositionMs: resumePosition,
    });
  };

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
            {series.title || 'Detalle de Serie'}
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

        {/* Hero Serie */}
        <View style={styles.heroSection}>
          <View style={styles.posterContainer}>
            {series.poster_path ? (
              <Image source={{ uri: series.poster_path }} style={styles.poster} resizeMode="cover" />
            ) : (
              <View style={[styles.poster, styles.placeholderBox]}>
                <Text style={styles.placeholderIcon}>📺</Text>
              </View>
            )}
          </View>

          <View style={styles.heroInfo}>
            <Text style={styles.seriesTitle}>{series.title}</Text>

            <View style={styles.metaRow}>
              <View style={styles.tagBadge}>
                <Text style={styles.tagText}>
                  {seasons.length > 0
                    ? `${seasons.length} ${seasons.length === 1 ? 'Temporada' : 'Temporadas'}`
                    : 'Serie de TV'}
                </Text>
              </View>
              <View style={styles.tagBadge}>
                <Text style={styles.tagText}>HD</Text>
              </View>
            </View>

            <Text style={styles.overviewText} numberOfLines={4}>
              {series.overview ||
                'Serie de televisión sincronizada desde tu Google Drive. Selecciona una temporada y reproduce cualquier episodio.'}
            </Text>
          </View>
        </View>

        {/* Selector de Temporadas */}
        {seasons.length > 0 && (
          <View style={styles.seasonsSection}>
            <Text style={styles.sectionTitle}>Temporadas</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seasonsScroll}>
              {seasons.map(s => {
                const isSelected = selectedSeason?.id === s.id;
                return (
                  <TouchableOpacity
                    key={`season-${s.id}`}
                    style={[styles.seasonChip, isSelected && styles.seasonChipActive]}
                    onPress={() => setSelectedSeason(s)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.seasonChipText, isSelected && styles.seasonChipTextActive]}>
                      {s.title || `Temporada ${s.season_number}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Lista de Episodios */}
        <View style={styles.episodesSection}>
          <Text style={styles.sectionTitle}>
            Episodios {episodes.length > 0 ? `(${episodes.length})` : ''}
          </Text>

          {loadingEpisodes ? (
            <ActivityIndicator color={COLORS.brandRed} style={styles.loadingIndicator} />
          ) : episodes.length === 0 ? (
            <GlassCard style={styles.emptyEpisodesCard}>
              <Text style={styles.emptyEpisodesText}>No se encontraron episodios en esta temporada.</Text>
            </GlassCard>
          ) : (
            episodes.map(ep => {
              const percent = Math.round((ep.playback_progress || 0) * 100);
              const hasProgress = percent > 5;

              return (
                <TouchableOpacity
                  key={`ep-${ep.id}`}
                  style={styles.episodeCard}
                  activeOpacity={0.8}
                  onPress={() => handlePlayEpisode(ep)}
                >
                  <GlassCard style={styles.episodeGlassInner}>
                    <View style={styles.episodeRow}>
                      {/* Miniatura del episodio */}
                      <View style={styles.stillContainer}>
                        {ep.still_path ? (
                          <Image source={{ uri: ep.still_path }} style={styles.stillImage} resizeMode="cover" />
                        ) : (
                          <View style={[styles.stillImage, styles.placeholderBox]}>
                            <Text style={styles.stillPlaceholderIcon}>▶</Text>
                          </View>
                        )}
                        {hasProgress && (
                          <View style={styles.progressBackground}>
                            <View style={[styles.progressFill, { width: `${Math.min(100, percent)}%` }]} />
                          </View>
                        )}
                      </View>

                      {/* Info del episodio */}
                      <View style={styles.episodeInfo}>
                        <Text style={styles.episodeNumber}>
                          Episodio {ep.episode_number}
                        </Text>
                        <Text style={styles.episodeTitle} numberOfLines={2}>
                          {ep.title}
                        </Text>
                        {hasProgress ? (
                          <Text style={styles.progressText}>{percent}% visto</Text>
                        ) : null}
                      </View>

                      {/* Icono de reproducción */}
                      <View style={styles.playIconCircle}>
                        <Text style={styles.playIconText}>▶</Text>
                      </View>
                    </View>
                  </GlassCard>
                </TouchableOpacity>
              );
            })
          )}
        </View>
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
    fontSize: 44,
  },
  heroInfo: {
    flex: 1,
    marginLeft: SPACING.md,
    justifyContent: 'flex-start',
  },
  seriesTitle: {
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
  overviewText: {
    fontSize: FONTS.sizes.xs + 1,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },
  seasonsSection: {
    marginTop: SPACING.md,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  seasonsScroll: {
    gap: SPACING.sm,
  },
  seasonChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  seasonChipActive: {
    backgroundColor: COLORS.brandRed,
    borderColor: COLORS.brandRed,
  },
  seasonChipText: {
    fontSize: FONTS.sizes.xs,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  seasonChipTextActive: {
    color: COLORS.textPrimary,
  },
  episodesSection: {
    marginTop: SPACING.lg,
  },
  loadingIndicator: {
    marginVertical: SPACING.xl,
  },
  emptyEpisodesCard: {
    padding: SPACING.lg,
    alignItems: 'center',
  },
  emptyEpisodesText: {
    color: COLORS.textMuted,
    fontSize: FONTS.sizes.sm,
  },
  episodeCard: {
    marginBottom: SPACING.sm,
  },
  episodeGlassInner: {
    padding: SPACING.sm,
  },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stillContainer: {
    width: 90,
    height: 56,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  stillImage: {
    width: '100%',
    height: '100%',
  },
  stillPlaceholderIcon: {
    fontSize: 18,
    color: COLORS.textMuted,
  },
  progressBackground: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.brandRed,
  },
  episodeInfo: {
    flex: 1,
    marginHorizontal: SPACING.md,
  },
  episodeNumber: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.brandRed,
    textTransform: 'uppercase',
  },
  episodeTitle: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  progressText: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  playIconCircle: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIconText: {
    fontSize: 12,
    color: COLORS.textPrimary,
    marginLeft: 2,
  },
});

