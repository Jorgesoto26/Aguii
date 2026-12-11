// src/screens/music/ExploreScreen.js
// Pantalla de Explorar y Búsqueda (Diseño Oficial Agüií - Dark Glassmorphism)

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import HeaderBrandAvatar from '../../components/HeaderBrandAvatar';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { musicService } from '../../services/musicService';
import { COLORS, SPACING, RADIUS, FONTS } from '../../theme/aguiiTheme';

const { width } = Dimensions.get('window');
const GENRE_CARD_WIDTH = (width - SPACING.md * 2 - SPACING.sm) / 2;

const GENRES = [
  {
    id: '1',
    name: 'Rock',
    gradient: ['#E52D27', '#B31217'],
    waveType: 'bars',
  },
  {
    id: '2',
    name: 'Pop',
    gradient: ['#FF007F', '#D80064'],
    waveType: 'curves',
  },
  {
    id: '3',
    name: 'Hip-Hop',
    gradient: ['#FF7300', '#E65100'],
    waveType: 'peaks',
  },
  {
    id: '4',
    name: 'Electrónica',
    gradient: ['#7B1FA2', '#512DA8'],
    waveType: 'circles',
  },
  {
    id: '5',
    name: 'Jazz & Blues',
    gradient: ['#0072CE', '#004BA0'],
    waveType: 'equalizer',
  },
  {
    id: '6',
    name: 'Clásica',
    gradient: ['#00897B', '#005B4F'],
    waveType: 'smooth',
  },
  {
    id: '7',
    name: 'Reggae',
    gradient: ['#689F38', '#33691E'],
    waveType: 'lines',
  },
  {
    id: '8',
    name: 'Metal',
    gradient: ['#455A64', '#263238'],
    waveType: 'radial',
  },
];

export default function ExploreScreen({ navigation }) {
  const { library } = useAuth();
  const { playTrack } = usePlayer();
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState({ tracks: [], artists: [], albums: [] });

  useEffect(() => {
    const libId = library?.id || library?.library_id;
    if (!searchQuery.trim() || !libId) {
      setResults({ tracks: [], artists: [], albums: [] });
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await musicService.search(libId, searchQuery);
        setResults(res);
      } catch (err) {
        console.log('Error buscando:', err);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery, library]);

  const hasResults =
    results.tracks.length > 0 || results.artists.length > 0 || results.albums.length > 0;

  const handleSelectGenre = genreName => {
    setSearchQuery(genreName);
  };

  return (
    <SafeAreaView style={styles.root}>
      <AppBackground />
      <View style={styles.container}>
        {/* Encabezado Principal según DiseñoBuscar.png */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Buscar</Text>
          <HeaderBrandAvatar size={42} />
        </View>

        {/* Barra de Búsqueda con Borde Neón Gradiente */}
        <View style={styles.searchBarWrapper}>
          <LinearGradient
            colors={COLORS.neonGradientBorder}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.searchGradientBorder}
          >
            <View style={styles.searchInner}>
              <Text style={styles.searchIcon}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Canciones, artistas o álbumes..."
                placeholderTextColor={COLORS.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {searching ? (
                <ActivityIndicator size="small" color={COLORS.brandCoral} />
              ) : searchQuery.length > 0 ? (
                <TouchableOpacity onPress={() => setSearchQuery('')} activeOpacity={0.7}>
                  <Text style={styles.clearIcon}>✕</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </LinearGradient>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {searchQuery.trim().length === 0 ? (
            <>
              {/* Sección: Explorar por género */}
              <Text style={styles.sectionTitle}>Explorar por género</Text>

              {/* Grid 2 Columnas de Géneros según DiseñoBuscar.png */}
              <View style={styles.genreGrid}>
                {GENRES.map(genre => (
                  <TouchableOpacity
                    key={genre.id}
                    style={styles.genreCard}
                    activeOpacity={0.85}
                    onPress={() => handleSelectGenre(genre.name)}
                  >
                    <LinearGradient
                      colors={genre.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.genreGradient}
                    >
                      <Text style={styles.genreTitle}>{genre.name}</Text>

                      {/* Decoración de onda de audio geométrica */}
                      <View style={styles.waveDecoration}>
                        <View style={[styles.waveLine, styles.waveLine1]} />
                        <View style={[styles.waveLine, styles.waveLine2]} />
                        <View style={[styles.waveLine, styles.waveLine3]} />
                        <View style={[styles.waveLine, styles.waveLine4]} />
                        <View style={[styles.waveLine, styles.waveLine5]} />
                      </View>
                    </LinearGradient>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : (
            /* Resultados de Búsqueda */
            <View style={styles.resultsContainer}>
              {searching ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="large" color={COLORS.brandCoral} />
                  <Text style={styles.loadingText}>Buscando en tu biblioteca...</Text>
                </View>
              ) : !hasResults ? (
                <GlassCard style={styles.emptyResultsCard}>
                  <Text style={styles.emptyResultsIcon}>🔍</Text>
                  <Text style={styles.emptyResultsTitle}>Sin resultados para "{searchQuery}"</Text>
                  <Text style={styles.emptyResultsSubtitle}>
                    Verifica que el nombre esté bien escrito o sincroniza tu Google Drive.
                  </Text>
                </GlassCard>
              ) : (
                <>
                  {/* Canciones */}
                  {results.tracks.length > 0 && (
                    <View style={styles.resultsSection}>
                      <Text style={styles.resultsSectionTitle}>
                        Canciones ({results.tracks.length})
                      </Text>
                      {results.tracks.map(track => (
                        <GlassCard
                          key={`track-${track.id}`}
                          style={styles.resultItemCard}
                          onPress={() => playTrack(track, results.tracks)}
                        >
                          <View style={styles.resultRow}>
                            {track.cover_path ? (
                              <Image source={{ uri: track.cover_path }} style={styles.resultCover} />
                            ) : (
                              <View style={styles.resultPlaceholder}>
                                <Text style={styles.placeholderEmoji}>🎵</Text>
                              </View>
                            )}
                            <View style={styles.resultMeta}>
                              <Text style={styles.resultTitle} numberOfLines={1}>
                                {track.title}
                              </Text>
                              <Text style={styles.resultSubtitle} numberOfLines={1}>
                                {track.artist_name} • {track.album_title}
                              </Text>
                            </View>
                            <Text style={styles.playArrowIcon}>▶</Text>
                          </View>
                        </GlassCard>
                      ))}
                    </View>
                  )}

                  {/* Álbumes */}
                  {results.albums.length > 0 && (
                    <View style={styles.resultsSection}>
                      <Text style={styles.resultsSectionTitle}>
                        Álbumes ({results.albums.length})
                      </Text>
                      {results.albums.map(album => (
                        <GlassCard
                          key={`album-${album.id}`}
                          style={styles.resultItemCard}
                          onPress={() => navigation.navigate('AlbumDetail', { album })}
                        >
                          <View style={styles.resultRow}>
                            {album.cover_path ? (
                              <Image source={{ uri: album.cover_path }} style={styles.resultCover} />
                            ) : (
                              <View style={styles.resultPlaceholder}>
                                <Text style={styles.placeholderEmoji}>💿</Text>
                              </View>
                            )}
                            <View style={styles.resultMeta}>
                              <Text style={styles.resultTitle} numberOfLines={1}>
                                {album.title}
                              </Text>
                              <Text style={styles.resultSubtitle} numberOfLines={1}>
                                {album.artist_name || 'Álbum'}
                              </Text>
                            </View>
                          </View>
                        </GlassCard>
                      ))}
                    </View>
                  )}
                </>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  headerTitle: {
    fontSize: FONTS.sizes.hero,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  searchBarWrapper: {
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  searchGradientBorder: {
    padding: 1.2,
    borderRadius: RADIUS.lg,
  },
  searchInner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(25, 18, 50, 0.75)',
    borderRadius: RADIUS.lg - 1.2,
    paddingHorizontal: SPACING.md,
    height: 50,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: FONTS.sizes.sm + 1,
    paddingVertical: 0,
  },
  clearIcon: {
    color: COLORS.textMuted,
    fontSize: 16,
    paddingHorizontal: SPACING.xs,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xxl + 80,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.md + 1,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: SPACING.md,
    marginBottom: SPACING.md,
  },
  genreGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  genreCard: {
    width: GENRE_CARD_WIDTH,
    height: 94,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  genreGradient: {
    flex: 1,
    padding: SPACING.md,
    justifyContent: 'space-between',
    position: 'relative',
  },
  genreTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  waveDecoration: {
    position: 'absolute',
    bottom: 8,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 24,
    opacity: 0.25,
  },
  waveLine: {
    backgroundColor: '#FFFFFF',
    width: 6,
    borderRadius: 3,
  },
  waveLine1: { height: 8 },
  waveLine2: { height: 18 },
  waveLine3: { height: 12 },
  waveLine4: { height: 22 },
  waveLine5: { height: 14 },
  resultsContainer: {
    marginTop: SPACING.md,
  },
  loadingBox: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.sm,
    marginTop: SPACING.sm,
  },
  emptyResultsCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.md,
  },
  emptyResultsIcon: {
    fontSize: 44,
    marginBottom: SPACING.sm,
  },
  emptyResultsTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  emptyResultsSubtitle: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  resultsSection: {
    marginBottom: SPACING.lg,
  },
  resultsSectionTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  resultItemCard: {
    marginBottom: SPACING.xs + 2,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resultCover: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
  },
  resultPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultMeta: {
    flex: 1,
    marginLeft: SPACING.md,
    marginRight: SPACING.sm,
  },
  resultTitle: {
    fontSize: FONTS.sizes.sm + 1,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  resultSubtitle: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  playArrowIcon: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  placeholderEmoji: {
    fontSize: 18,
  },
});
