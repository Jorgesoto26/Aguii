// src/screens/video/CinemaHomeScreen.js
// Pantalla Principal de Películas y Series (Diseño Oficial Agüií - Dark Glassmorphism)

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  RefreshControl,
  Dimensions,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import HeaderBrandAvatar from '../../components/HeaderBrandAvatar';
import Skeleton from '../../components/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { videoService } from '../../services/videoService';
import { eventBus, EVENTS } from '../../utils/eventBus';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.38;
const BANNER_HEIGHT = 200;

export default function CinemaHomeScreen({ navigation }) {
  const { library } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'movies' | 'series'

  const [continueWatching, setContinueWatching] = useState([]);
  const [movies, setMovies] = useState([]);
  const [seriesList, setSeriesList] = useState([]);

  const loadData = useCallback(async () => {
    if (!library?.library_id) {
      setLoading(false);
      return;
    }

    try {
      const [resContinue, resMovies, resSeries] = await Promise.all([
        videoService.getContinueWatching(library.library_id),
        videoService.getMovies(library.library_id),
        videoService.getSeries(library.library_id),
      ]);

      setContinueWatching(resContinue || []);
      setMovies(resMovies || []);
      setSeriesList(resSeries || []);
    } catch (err) {
      console.log('Error cargando videoteca:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [library?.library_id]);

  useEffect(() => {
    loadData();

    const unsubSync = eventBus.on(EVENTS.SYNC_COMPLETED, () => loadData());
    const unsubProgress = eventBus.on(EVENTS.PLAYBACK_PROGRESS, () => loadData());

    return () => {
      unsubSync();
      unsubProgress();
    };
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // Ítem destacado para el banner
  const featuredItem = movies.length > 0 ? movies[0] : seriesList.length > 0 ? seriesList[0] : null;

  const renderContinueItem = ({ item }) => {
    const isEpisode = item.media_type === 'episode';
    const percent = Math.round((item.playback_progress || 0) * 100);

    return (
      <TouchableOpacity
        style={styles.continueCard}
        activeOpacity={0.8}
        onPress={() => {
          if (isEpisode) {
            navigation.navigate('SeriesDetail', { seriesId: item.series_id, initialEpisodeId: item.id });
          } else {
            navigation.navigate('MovieDetail', { movie: item });
          }
        }}
      >
        <View style={styles.continueImageContainer}>
          {item.poster_path ? (
            <Image source={{ uri: item.poster_path }} style={styles.continueImage} resizeMode="cover" />
          ) : (
            <View style={[styles.continueImage, styles.placeholderBox]}>
              <Text style={styles.placeholderIcon}>{isEpisode ? '📺' : '🎬'}</Text>
            </View>
          )}
          <View style={styles.playOverlay}>
            <View style={styles.playMiniCircle}>
              <Text style={styles.playMiniIcon}>▶</Text>
            </View>
          </View>
          {/* Barra de progreso de visualización */}
          <View style={styles.continueProgressBg}>
            <View style={[styles.continueProgressFill, { width: `${Math.min(100, Math.max(5, percent))}%` }]} />
          </View>
        </View>

        <Text style={styles.continueTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.continueSubtitle} numberOfLines={1}>
          {isEpisode ? `T${item.season_number} • Ep ${item.episode_number}` : `${percent}% visto`}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderMovieItem = ({ item }) => (
    <TouchableOpacity
      style={styles.mediaCard}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('MovieDetail', { movie: item })}
    >
      <View style={styles.posterContainer}>
        {item.poster_path ? (
          <Image source={{ uri: item.poster_path }} style={styles.posterImage} resizeMode="cover" />
        ) : (
          <View style={[styles.posterImage, styles.placeholderBox]}>
            <Text style={styles.placeholderIcon}>🎬</Text>
          </View>
        )}
        {item.release_year && (
          <View style={styles.badgeYear}>
            <Text style={styles.badgeYearText}>{item.release_year}</Text>
          </View>
        )}
      </View>
      <Text style={styles.mediaTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.mediaSubtitle} numberOfLines={1}>
        {item.duration_minutes ? `${item.duration_minutes} min` : 'Película'}
      </Text>
    </TouchableOpacity>
  );

  const renderSeriesItem = ({ item }) => (
    <TouchableOpacity
      style={styles.mediaCard}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('SeriesDetail', { series: item })}
    >
      <View style={styles.posterContainer}>
        {item.poster_path ? (
          <Image source={{ uri: item.poster_path }} style={styles.posterImage} resizeMode="cover" />
        ) : (
          <View style={[styles.posterImage, styles.placeholderBox]}>
            <Text style={styles.placeholderIcon}>📺</Text>
          </View>
        )}
        {item.total_seasons && (
          <View style={styles.badgeYear}>
            <Text style={styles.badgeYearText}>
              {item.total_seasons} {item.total_seasons === 1 ? 'Temp' : 'Temps'}
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.mediaTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.mediaSubtitle} numberOfLines={1}>
        Serie de TV
      </Text>
    </TouchableOpacity>
  );

  const hasContent = movies.length > 0 || seriesList.length > 0;

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.brandCoral}
          />
        }
      >
        {/* Encabezado según DiseñoCine.png */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerSubtitle}>CATÁLOGO AUDIOVISUAL</Text>
            <Text style={styles.headerTitle}>Cine & Series</Text>
          </View>

          <View style={styles.headerRightActions}>
            <HeaderBrandAvatar size={42} />
            <TouchableOpacity
              style={styles.syncIconButton}
              activeOpacity={0.7}
              onPress={() => navigation.navigate('DriveSync')}
            >
              <Text style={styles.syncIcon}>☁️</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Filtros rápidos: Todo / Películas / Series */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
            onPress={() => setFilter('all')}
            activeOpacity={0.8}
          >
            <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
              Todo
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'movies' && styles.filterChipActive]}
            onPress={() => setFilter('movies')}
            activeOpacity={0.8}
          >
            <Text style={[styles.filterText, filter === 'movies' && styles.filterTextActive]}>
              Películas
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'series' && styles.filterChipActive]}
            onPress={() => setFilter('series')}
            activeOpacity={0.8}
          >
            <Text style={[styles.filterText, filter === 'series' && styles.filterTextActive]}>
              Series
            </Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.skeletonContainer}>
            <Skeleton width="100%" height={BANNER_HEIGHT} borderRadius={RADIUS.lg} />
            <View style={styles.skeletonSection}>
              <Skeleton width={180} height={20} borderRadius={RADIUS.sm} />
              <View style={styles.skeletonRow}>
                <Skeleton width={CARD_WIDTH} height={CARD_WIDTH * 1.5} borderRadius={RADIUS.md} />
                <Skeleton width={CARD_WIDTH} height={CARD_WIDTH * 1.5} borderRadius={RADIUS.md} />
              </View>
            </View>
          </View>
        ) : !hasContent ? (
          /* Estado Vacío idéntico a DiseñoCine.png */
          <GlassCard style={styles.emptyCard}>
            <View style={styles.clapperboardContainer}>
              <Text style={styles.clapperboardIcon}>🎬</Text>
            </View>
            <Text style={styles.emptyTitle}>Tu Videoteca está vacía</Text>
            <Text style={styles.emptyDesc}>
              Conecta Google Drive y sincroniza tus películas y series organizadas en carpetas ('Peliculas/' y 'Series/').
            </Text>
            <TouchableOpacity
              style={styles.emptyButton}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('DriveSync')}
            >
              <Text style={styles.driveIconTriangle}>▲</Text>
              <Text style={styles.emptyButtonText}>Conectar Google Drive</Text>
            </TouchableOpacity>
          </GlassCard>
        ) : (
          <>
            {/* Banner Destacado (Spotlight) */}
            {filter === 'all' && featuredItem && (
              <TouchableOpacity
                style={styles.featuredContainer}
                activeOpacity={0.9}
                onPress={() => {
                  if (featuredItem.total_seasons !== undefined) {
                    navigation.navigate('SeriesDetail', { series: featuredItem });
                  } else {
                    navigation.navigate('MovieDetail', { movie: featuredItem });
                  }
                }}
              >
                <GlassCard style={styles.featuredCard}>
                  <View style={styles.featuredRow}>
                    {featuredItem.poster_path ? (
                      <Image
                        source={{ uri: featuredItem.poster_path }}
                        style={styles.featuredImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={[styles.featuredImage, styles.placeholderBox]}>
                        <Text style={styles.featuredPlaceholderIcon}>🎬</Text>
                      </View>
                    )}
                    <View style={styles.featuredInfo}>
                      <View style={styles.featuredTag}>
                        <Text style={styles.featuredTagText}>
                          {featuredItem.total_seasons !== undefined ? 'SERIE DESTACADA' : 'PELÍCULA DESTACADA'}
                        </Text>
                      </View>
                      <Text style={styles.featuredTitle} numberOfLines={2}>
                        {featuredItem.title}
                      </Text>
                      <Text style={styles.featuredMeta}>
                        {featuredItem.release_year ? `${featuredItem.release_year} • ` : ''}
                        {featuredItem.total_seasons !== undefined
                          ? `${featuredItem.total_seasons} Temporadas`
                          : featuredItem.duration_minutes
                          ? `${featuredItem.duration_minutes} min`
                          : 'Disponible'}
                      </Text>
                      <View style={styles.featuredButton}>
                        <Text style={styles.featuredButtonIcon}>▶</Text>
                        <Text style={styles.featuredButtonText}>Ver Detalles</Text>
                      </View>
                    </View>
                  </View>
                </GlassCard>
              </TouchableOpacity>
            )}

            {/* Carrusel Continuar Viendo */}
            {continueWatching.length > 0 && filter === 'all' && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Continuar viendo</Text>
                </View>
                <FlatList
                  data={continueWatching}
                  keyExtractor={item => `cont-${item.id}`}
                  renderItem={renderContinueItem}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalList}
                />
              </View>
            )}

            {/* Sección Películas */}
            {(filter === 'all' || filter === 'movies') && movies.length > 0 && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Películas ({movies.length})</Text>
                </View>
                <FlatList
                  data={movies}
                  keyExtractor={item => `mov-${item.id}`}
                  renderItem={renderMovieItem}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalList}
                />
              </View>
            )}

            {/* Sección Series */}
            {(filter === 'all' || filter === 'series') && seriesList.length > 0 && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Series ({seriesList.length})</Text>
                </View>
                <FlatList
                  data={seriesList}
                  keyExtractor={item => `ser-${item.id}`}
                  renderItem={renderSeriesItem}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalList}
                />
              </View>
            )}
          </>
        )}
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    marginTop: SPACING.xs,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.accentCoral,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.0,
  },
  headerTitle: {
    fontSize: FONTS.sizes.xxl,
    fontWeight: '900',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
  },
  syncIconButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncIcon: {
    fontSize: 20,
  },
  filterRow: {
    flexDirection: 'row',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: SPACING.md + 4,
    paddingVertical: SPACING.xs + 3,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  filterChipActive: {
    backgroundColor: COLORS.brandCoral,
    borderColor: COLORS.brandCoral,
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs + 1,
    fontWeight: '700',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  skeletonContainer: {
    paddingTop: SPACING.sm,
  },
  skeletonSection: {
    marginTop: SPACING.lg,
  },
  skeletonRow: {
    flexDirection: 'row',
    marginTop: SPACING.md,
    gap: SPACING.md,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl + 12,
    paddingHorizontal: SPACING.lg,
    marginTop: SPACING.xs,
  },
  clapperboardContainer: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  clapperboardIcon: {
    fontSize: 42,
  },
  emptyTitle: {
    fontSize: FONTS.sizes.lg + 1,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  emptyDesc: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.xl,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brandCoral,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.full,
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
  },
  driveIconTriangle: {
    color: '#FFD700',
    fontSize: 14,
    marginRight: 8,
    transform: [{ rotate: '30deg' }],
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: FONTS.sizes.sm + 1,
    fontWeight: '700',
  },
  featuredContainer: {
    marginBottom: SPACING.lg,
  },
  featuredCard: {
    padding: SPACING.md,
  },
  featuredRow: {
    flexDirection: 'row',
  },
  featuredImage: {
    width: 100,
    height: 145,
    borderRadius: RADIUS.md,
  },
  featuredPlaceholderIcon: {
    fontSize: 32,
  },
  featuredInfo: {
    flex: 1,
    marginLeft: SPACING.md,
    justifyContent: 'space-between',
  },
  featuredTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 94, 87, 0.2)',
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  featuredTagText: {
    color: COLORS.brandCoral,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  featuredTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  featuredMeta: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    marginVertical: 4,
  },
  featuredButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.brandCoral,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.sm,
  },
  featuredButtonIcon: {
    color: COLORS.textPrimary,
    fontSize: 12,
    marginRight: 6,
  },
  featuredButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.xs,
    fontWeight: '700',
  },
  sectionContainer: {
    marginBottom: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  horizontalList: {
    gap: SPACING.md,
  },
  continueCard: {
    width: CARD_WIDTH * 1.25,
  },
  continueImageContainer: {
    width: '100%',
    height: (CARD_WIDTH * 1.25) * 0.58,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  continueImage: {
    width: '100%',
    height: '100%',
  },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playMiniCircle: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255, 94, 87, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playMiniIcon: {
    color: '#FFFFFF',
    fontSize: 14,
    marginLeft: 2,
  },
  continueProgressBg: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  continueProgressFill: {
    height: '100%',
    backgroundColor: COLORS.brandCoral,
  },
  continueTitle: {
    fontSize: FONTS.sizes.xs + 1,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  continueSubtitle: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  mediaCard: {
    width: CARD_WIDTH,
  },
  posterContainer: {
    width: CARD_WIDTH,
    height: CARD_WIDTH * 1.45,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  posterImage: {
    width: '100%',
    height: '100%',
  },
  placeholderBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  placeholderIcon: {
    fontSize: 32,
  },
  badgeYear: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  badgeYearText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  mediaTitle: {
    fontSize: FONTS.sizes.xs + 1,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  mediaSubtitle: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
