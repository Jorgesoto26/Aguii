// src/screens/radio/RadioHomeScreen.js
// Pantalla Oficial de Emisoras Colombianas en Vivo (Optimizada 60fps: React.memo, búsqueda indexada y pager persistente)

import React, {
  memo,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useDeferredValue,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppBackground from '../../components/AppBackground';
import GlassCard from '../../components/GlassCard';
import { usePlayer } from '../../context/PlayerContext';
import {
  radioService,
  GENRE_CATEGORIES,
  TOP_COLOMBIAN_STATIONS,
} from '../../services/radioService';
import { normalizeRadioText } from '../../services/colombiaRadioData';
import { promptBatteryOptimizationSettings } from '../../utils/batteryOptimization';
import { COLORS, SPACING, RADIUS } from '../../theme/aguiiTheme';

const LIST_ROW_HEIGHT = 59; // 54px tarjeta + 5px margen inferior

function getInitials(name) {
  const words = (name || 'R').trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return (words[0] || 'R').slice(0, 2).toUpperCase();
}

const StationLogo = memo(function StationLogo({ uri, name, size = 58 }) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [uri]);

  const containerStyle = useMemo(
    () => ({ width: size, height: size, borderRadius: size / 2 }),
    [size]
  );

  const imageStyle = useMemo(
    () => ({
      width: size - 6,
      height: size - 6,
      borderRadius: (size - 6) / 2,
    }),
    [size]
  );

  if (!uri || hasError) {
    return (
      <View style={[styles.logoFallback, containerStyle]}>
        <Text style={[styles.logoFallbackText, size < 44 && styles.logoFallbackTextSmall]}>
          {getInitials(name)}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.logoWhiteSurface, containerStyle]}>
      <Image
        source={{ uri }}
        style={imageStyle}
        resizeMode="contain"
        onError={() => setHasError(true)}
      />
    </View>
  );
});

const DepartmentItemCard = memo(function DepartmentItemCard({
  item,
  viewMode,
  onSelect,
}) {
  const handlePress = useCallback(() => onSelect(item), [onSelect, item]);
  const shieldColorStyle = useMemo(
    () => ({ backgroundColor: `${item.color}25`, borderColor: item.color }),
    [item.color]
  );
  const shieldTextStyle = useMemo(() => ({ color: item.color }), [item.color]);
  const initials = item.name.slice(0, 2).toUpperCase();
  const countLabel = `${item.count} ${item.count === 1 ? 'emisora' : 'emisoras'}`;

  if (viewMode === 'list') {
    return (
      <View style={styles.listRowWrap}>
        <TouchableOpacity
          style={styles.deptListInner}
          onPress={handlePress}
          activeOpacity={0.78}
        >
          <View style={[styles.deptShieldSmall, shieldColorStyle]}>
            <Text style={[styles.deptShieldTextSmall, shieldTextStyle]}>{initials}</Text>
          </View>
          <View style={styles.compactInfo}>
            <Text style={styles.compactTitle} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.compactSub} numberOfLines={1}>
              {item.capital}
            </Text>
          </View>
          <Text style={styles.deptListCount}>{countLabel} ›</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.deptCol}>
      <TouchableOpacity
        style={styles.deptCardInner}
        onPress={handlePress}
        activeOpacity={0.78}
      >
        <View style={[styles.deptShield, shieldColorStyle]}>
          <Text style={[styles.deptShieldText, shieldTextStyle]}>{initials}</Text>
        </View>
        <Text style={styles.deptName} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={styles.deptCount}>{countLabel}</Text>
      </TouchableOpacity>
    </View>
  );
});

const StationItemCard = memo(function StationItemCard({
  item,
  viewMode,
  isPlayingThis,
  isTargetLoading,
  isFav,
  onPlay,
  onToggleFavorite,
}) {
  const handlePress = useCallback(() => onPlay(item), [onPlay, item]);
  const handleFavPress = useCallback(
    e => onToggleFavorite(item.id, e),
    [onToggleFavorite, item.id]
  );

  if (viewMode === 'list') {
    return (
      <View style={styles.listRowWrap}>
        <TouchableOpacity
          style={[
            styles.stationListInner,
            isPlayingThis && styles.stationCardInnerActive,
          ]}
          onPress={handlePress}
          activeOpacity={0.78}
        >
          <View style={styles.compactLogoWrap}>
            <StationLogo uri={item.logo} name={item.name} size={38} />
            {isTargetLoading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="small" color={COLORS.brandCoral} />
              </View>
            )}
          </View>

          <View style={styles.compactInfo}>
            <View style={styles.listTitleRow}>
              <Text style={styles.compactTitle} numberOfLines={1}>
                {item.name}
              </Text>
              {isPlayingThis && (
                <View style={styles.listLivePill}>
                  <Text style={styles.listLiveText}>EN VIVO</Text>
                </View>
              )}
            </View>
            <Text style={styles.compactSub} numberOfLines={1}>
              {item.city || 'Colombia'} • {item.dial || 'Online'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleFavPress}
            style={styles.compactFavBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.compactHeart}>{isFav ? '❤️' : '🤍'}</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.cardCol}>
      <TouchableOpacity
        style={[
          styles.stationCardInner,
          isPlayingThis && styles.stationCardInnerActive,
        ]}
        onPress={handlePress}
        activeOpacity={0.78}
      >
        <View style={styles.cardHeader}>
          <View style={styles.dialBadge}>
            <Text style={styles.dialText} numberOfLines={1}>
              {item.dial || 'En Vivo'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleFavPress}
            style={styles.favoriteButton}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.favoriteHeart}>{isFav ? '❤️' : '🤍'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.logoContainer}>
          <StationLogo uri={item.logo} name={item.name} size={62} />

          {isPlayingThis && (
            <View style={styles.playingWaveBadge}>
              <Text style={styles.playingDot}>🔴</Text>
              <Text style={styles.playingText}>EN VIVO</Text>
            </View>
          )}

          {isTargetLoading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color={COLORS.brandCoral} />
            </View>
          )}
        </View>

        <View style={styles.cardInfo}>
          <Text style={styles.stationName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.stationCity} numberOfLines={1}>
            {item.city || 'Colombia'}
          </Text>
          {item.genre ? (
            <Text style={styles.stationGenre} numberOfLines={1}>
              {item.genre}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    </View>
  );
});

const CategoryPageList = memo(function CategoryPageList({
  categoryId,
  pageWidth,
  isDeptGrid,
  data,
  viewMode,
  favoriteSet,
  activeStationId,
  isPlaying,
  activeStationLoadingId,
  refreshing,
  onRefresh,
  onSelectDepartment,
  onPlayStation,
  onToggleFavorite,
}) {
  const numColumns = isDeptGrid
    ? viewMode === 'grid'
      ? 3
      : 1
    : viewMode === 'grid'
      ? 2
      : 1;

  const pageWrapStyle = useMemo(
    () => [styles.pageWrap, { width: pageWidth }],
    [pageWidth]
  );

  const renderItem = useCallback(
    ({ item }) => {
      if (isDeptGrid) {
        return (
          <DepartmentItemCard
            item={item}
            viewMode={viewMode}
            onSelect={onSelectDepartment}
          />
        );
      }
      const isPlayingThis =
        isPlaying &&
        activeStationId !== null &&
        (activeStationId === `radio_${item.id}` ||
          activeStationId === item.name?.toLowerCase());

      return (
        <StationItemCard
          item={item}
          viewMode={viewMode}
          isPlayingThis={isPlayingThis}
          isTargetLoading={activeStationLoadingId === item.id}
          isFav={favoriteSet.has(item.id)}
          onPlay={onPlayStation}
          onToggleFavorite={onToggleFavorite}
        />
      );
    },
    [
      isDeptGrid,
      viewMode,
      isPlaying,
      activeStationId,
      activeStationLoadingId,
      favoriteSet,
      onSelectDepartment,
      onPlayStation,
      onToggleFavorite,
    ]
  );

  const getItemLayout = useMemo(() => {
    if (viewMode !== 'list') return undefined;
    return (_, index) => ({
      length: LIST_ROW_HEIGHT,
      offset: LIST_ROW_HEIGHT * index,
      index,
    });
  }, [viewMode]);

  return (
    <View style={pageWrapStyle}>
      <FlatList
        key={`${categoryId}-${isDeptGrid ? 'depts' : 'st'}-${viewMode}`}
        data={data}
        keyExtractor={item =>
          isDeptGrid ? `dept_${item.id}` : `${categoryId}_${item.id}`
        }
        renderItem={renderItem}
        numColumns={numColumns}
        getItemLayout={getItemLayout}
        contentContainerStyle={styles.listContent}
        columnWrapperStyle={
          numColumns > 1
            ? isDeptGrid
              ? styles.deptColumnWrapper
              : styles.columnWrapper
            : undefined
        }
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.brandCoral}
            colors={[COLORS.brandCoral]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📻</Text>
            <Text style={styles.emptyTitle}>No se encontraron emisoras</Text>
            <Text style={styles.emptySubtitle}>
              {categoryId === 'favorites'
                ? 'Aún no has agregado emisoras a tus favoritas. Toca el corazón en cualquier emisora para guardarla.'
                : 'Desliza hacia otra categoría o usa el buscador superior.'}
            </Text>
          </View>
        }
      />
    </View>
  );
});

export default function RadioHomeScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const {
    currentTrack,
    isPlaying,
    playbackError,
    clearPlaybackError,
    togglePlayPause,
  } = usePlayer();

  const [allStations, setAllStations] = useState(TOP_COLOMBIAN_STATIONS);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [mountedCenterIndex, setMountedCenterIndex] = useState(0);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeStationLoadingId, setActiveStationLoadingId] = useState(null);
  const [localPlayError, setLocalPlayError] = useState(null);

  const pillListRef = useRef(null);
  const pagerRef = useRef(null);
  const highlightedIndexRef = useRef(0);

  const loadInitialData = useCallback(async (forceRefresh = false) => {
    try {
      if (!forceRefresh) setLoading(true);
      const [favs, fullList] = await Promise.all([
        radioService.getFavoriteIds(),
        radioService.getAllStations(forceRefresh),
      ]);
      const validList =
        fullList && fullList.length > 0 ? fullList : TOP_COLOMBIAN_STATIONS;
      setFavoriteIds(favs || []);
      setAllStations(validList);
    } catch {
      setAllStations(TOP_COLOMBIAN_STATIONS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData(false);
  }, [loadInitialData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadInitialData(true);
    } finally {
      setRefreshing(false);
    }
  }, [loadInitialData]);

  const scrollPillToIndex = useCallback(index => {
    if (pillListRef.current && index >= 0 && index < GENRE_CATEGORIES.length) {
      pillListRef.current.scrollToIndex({
        index,
        animated: true,
        viewPosition: 0.5,
      });
    }
  }, []);

  const selectCategoryByIndex = useCallback(
    index => {
      const clamped = Math.max(0, Math.min(index, GENRE_CATEGORIES.length - 1));
      const cat = GENRE_CATEGORIES[clamped];
      if (!cat) return;

      highlightedIndexRef.current = clamped;
      setHighlightedIndex(clamped);
      setMountedCenterIndex(clamped);
      if (cat.id !== 'departments') {
        setSelectedDepartment(null);
      }
      scrollPillToIndex(clamped);
      if (pagerRef.current && screenWidth > 0) {
        pagerRef.current.scrollTo({ x: clamped * screenWidth, animated: true });
      }
    },
    [scrollPillToIndex, screenWidth]
  );

  // En onScroll solo actualizamos la píldora activa (ligero, sin montar FlatLists en medio del gesto)
  const handlePagerScroll = useCallback(
    event => {
      if (!screenWidth) return;
      const offsetX = event.nativeEvent.contentOffset.x;
      const pageIndex = Math.max(
        0,
        Math.min(GENRE_CATEGORIES.length - 1, Math.round(offsetX / screenWidth))
      );
      if (pageIndex !== highlightedIndexRef.current) {
        highlightedIndexRef.current = pageIndex;
        setHighlightedIndex(pageIndex);
        scrollPillToIndex(pageIndex);
      }
    },
    [screenWidth, scrollPillToIndex]
  );

  // Al terminar la animación del swipe actualizamos la ventana de páginas montadas
  const handlePagerMomentumEnd = useCallback(
    event => {
      if (!screenWidth) return;
      const offsetX = event.nativeEvent.contentOffset.x;
      const pageIndex = Math.max(
        0,
        Math.min(GENRE_CATEGORIES.length - 1, Math.round(offsetX / screenWidth))
      );
      highlightedIndexRef.current = pageIndex;
      setHighlightedIndex(pageIndex);
      setMountedCenterIndex(pageIndex);
      const cat = GENRE_CATEGORIES[pageIndex];
      if (cat && cat.id !== 'departments') {
        setSelectedDepartment(null);
      }
    },
    [screenWidth]
  );

  const handleToggleFavorite = useCallback(async (stationId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const updated = await radioService.toggleFavorite(stationId);
    setFavoriteIds(updated);
  }, []);

  const handlePlayStation = useCallback(
    async station => {
      try {
        setLocalPlayError(null);
        clearPlaybackError();
        setActiveStationLoadingId(station.id);
        await radioService.playStation(station);
      } catch (err) {
        setLocalPlayError(
          err?.message ||
            `No se pudo reproducir ${station.name || 'la emisora'}.`
        );
      } finally {
        setActiveStationLoadingId(null);
      }
    },
    [clearPlaybackError]
  );

  const handleDismissError = useCallback(() => {
    setLocalPlayError(null);
    clearPlaybackError();
  }, [clearPlaybackError]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const departmentsList = useMemo(
    () => radioService.getDepartmentsWithCounts(allStations),
    [allStations]
  );

  // Pre-calcular categorías usando allStations + favoriteSet
  const categorizedMap = useMemo(() => {
    const map = {};
    for (const cat of GENRE_CATEGORIES) {
      if (cat.id === 'departments') {
        map[cat.id] = selectedDepartment
          ? radioService.filterByDepartment(allStations, selectedDepartment.id)
          : [];
      } else if (cat.id === 'favorites') {
        map[cat.id] = allStations.filter(s => favoriteSet.has(s.id));
      } else {
        map[cat.id] = radioService.filterByGenre(allStations, cat.id);
      }
    }
    return map;
  }, [allStations, favoriteSet, selectedDepartment]);

  // Búsqueda diferida O(n) normalizando tildes sobre el índice precomputado `_searchText`
  const isSearching = searchQuery.trim().length > 0;
  const searchResults = useMemo(() => {
    const cleanQuery = normalizeRadioText(deferredQuery);
    if (!cleanQuery) return [];
    return allStations.filter(s => {
      if (s._searchText) return s._searchText.includes(cleanQuery);
      return normalizeRadioText(`${s.name} ${s.city} ${s.dial}`).includes(cleanQuery);
    });
  }, [deferredQuery, allStations]);

  const activeStationId = useMemo(() => {
    if (!currentTrack) return null;
    if (currentTrack.id) return String(currentTrack.id);
    return currentTrack.rawItem?.name?.toLowerCase() || null;
  }, [currentTrack]);

  const currentlyPlayingRadio = useMemo(() => {
    if (!currentTrack) return null;
    const isRadio =
      currentTrack.isLive ||
      currentTrack.rawItem?.isRadio ||
      String(currentTrack.id).startsWith('radio_');

    if (!isRadio) return null;

    return {
      title: currentTrack.title,
      artist: currentTrack.artist,
      artwork: currentTrack.artwork,
      stationName: currentTrack.rawItem?.name || currentTrack.title,
      hasSongMetadata: Boolean(currentTrack.liveSongTitle),
    };
  }, [currentTrack]);

  const renderSearchItem = useCallback(
    ({ item }) => {
      const isPlayingThis =
        isPlaying &&
        activeStationId !== null &&
        (activeStationId === `radio_${item.id}` ||
          activeStationId === item.name?.toLowerCase());

      return (
        <StationItemCard
          item={item}
          viewMode={viewMode}
          isPlayingThis={isPlayingThis}
          isTargetLoading={activeStationLoadingId === item.id}
          isFav={favoriteSet.has(item.id)}
          onPlay={handlePlayStation}
          onToggleFavorite={handleToggleFavorite}
        />
      );
    },
    [
      isPlaying,
      activeStationId,
      viewMode,
      activeStationLoadingId,
      favoriteSet,
      handlePlayStation,
      handleToggleFavorite,
    ]
  );

  const searchGetItemLayout = useMemo(() => {
    if (viewMode !== 'list') return undefined;
    return (_, index) => ({
      length: LIST_ROW_HEIGHT,
      offset: LIST_ROW_HEIGHT * index,
      index,
    });
  }, [viewMode]);

  const activeCategory = GENRE_CATEGORIES[highlightedIndex];
  const activeError = localPlayError || playbackError;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor="#0E0A1E" translucent />
      <AppBackground />

      {/* Cabecera Principal */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerEmoji}>📻</Text>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>Radio Colombia</Text>
            <Text style={styles.headerSubtitle}>
              {allStations.length} emisoras • FM, AM, Locales e Internet
            </Text>
          </View>
          <TouchableOpacity
            style={styles.batteryBtn}
            onPress={promptBatteryOptimizationSettings}
            activeOpacity={0.75}
          >
            <Text style={styles.batteryBtnText}>🔋</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Barra de Búsqueda + Botón Cambiar Vista (Cuadrícula / Lista) */}
      <View style={styles.searchContainer}>
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar emisora, ciudad (ej. Manizales), AM/FM..."
              placeholderTextColor={COLORS.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                style={styles.clearButton}
              >
                <Text style={styles.clearIcon}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.viewToggleBtn}
            onPress={() => setViewMode(prev => (prev === 'grid' ? 'list' : 'grid'))}
            activeOpacity={0.75}
          >
            <Text style={styles.viewToggleIcon}>
              {viewMode === 'grid' ? '☰' : '▦'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Banner de Emisora / Canción en Vivo */}
      {currentlyPlayingRadio && (
        <View style={styles.nowTunedContainer}>
          <GlassCard style={styles.nowTunedCard} innerStyle={styles.nowTunedInner}>
            <View style={styles.nowTunedArtworkWrap}>
              <StationLogo
                uri={currentlyPlayingRadio.artwork}
                name={currentlyPlayingRadio.stationName}
                size={46}
              />
            </View>

            <View style={styles.nowTunedLeft}>
              <View style={styles.livePulseBadge}>
                <Text style={styles.livePulseDot}>🔴</Text>
                <Text style={styles.livePulseText}>
                  {currentlyPlayingRadio.hasSongMetadata ? 'SONANDO AHORA' : 'SINTONIZADA'}
                </Text>
              </View>
              <Text style={styles.nowTunedTitle} numberOfLines={1}>
                {currentlyPlayingRadio.title}
              </Text>
              <Text style={styles.nowTunedArtist} numberOfLines={1}>
                {currentlyPlayingRadio.artist}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.nowTunedPlayBtn}
              onPress={togglePlayPause}
              activeOpacity={0.8}
            >
              <Text style={styles.nowTunedPlayIcon}>{isPlaying ? '⏸' : '▶'}</Text>
            </TouchableOpacity>
          </GlassCard>
        </View>
      )}

      {/* Banner de error de reproducción descartable */}
      {Boolean(activeError) && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerIcon}>⚠️</Text>
          <Text style={styles.errorBannerText} numberOfLines={2}>
            {activeError}
          </Text>
          <TouchableOpacity
            onPress={handleDismissError}
            style={styles.errorDismissBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.errorDismissText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Filtros de Categorías */}
      {!isSearching && (
        <View style={styles.genreListWrapper}>
          <FlatList
            ref={pillListRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            data={GENRE_CATEGORIES}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.genreScrollContent}
            onScrollToIndexFailed={() => {}}
            renderItem={({ item, index }) => {
              const isSelected = highlightedIndex === index;
              return (
                <TouchableOpacity
                  onPress={() => selectCategoryByIndex(index)}
                  style={[styles.genrePill, isSelected && styles.genrePillActive]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.genrePillText,
                      isSelected && styles.genrePillTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {/* Barra de retorno compacta al entrar a un Departamento */}
      {activeCategory?.id === 'departments' && selectedDepartment && !isSearching && (
        <TouchableOpacity
          style={styles.deptHeaderBar}
          onPress={() => setSelectedDepartment(null)}
          activeOpacity={0.8}
        >
          <Text style={styles.deptBackArrow}>←</Text>
          <Text style={styles.deptHeaderTitle} numberOfLines={1}>
            {selectedDepartment.name} ({(categorizedMap.departments || []).length})
          </Text>
          <Text style={styles.deptChangeText}>Cambiar</Text>
        </TouchableOpacity>
      )}

      {/* Contenido Principal: Pager persistente + Overlay de Búsqueda */}
      <View style={styles.contentArea}>
        {loading && !refreshing && allStations.length <= TOP_COLOMBIAN_STATIONS.length ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.brandCoral} />
            <Text style={styles.loadingText}>Cargando emisoras de Colombia...</Text>
          </View>
        ) : (
          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={handlePagerScroll}
            onMomentumScrollEnd={handlePagerMomentumEnd}
            keyboardShouldPersistTaps="handled"
            pointerEvents={isSearching ? 'none' : 'auto'}
            style={isSearching ? styles.hiddenPager : undefined}
          >
            {GENRE_CATEGORIES.map((cat, idx) => {
              const isNearMounted = Math.abs(idx - mountedCenterIndex) <= 1;
              if (!isNearMounted) {
                return (
                  <View key={cat.id} style={{ width: screenWidth }} />
                );
              }

              const isDeptGrid = cat.id === 'departments' && !selectedDepartment;
              const pageData = isDeptGrid
                ? departmentsList
                : categorizedMap[cat.id] || [];

              return (
                <CategoryPageList
                  key={cat.id}
                  categoryId={cat.id}
                  pageWidth={screenWidth}
                  isDeptGrid={isDeptGrid}
                  data={pageData}
                  viewMode={viewMode}
                  favoriteSet={favoriteSet}
                  activeStationId={activeStationId}
                  isPlaying={isPlaying}
                  activeStationLoadingId={activeStationLoadingId}
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  onSelectDepartment={setSelectedDepartment}
                  onPlayStation={handlePlayStation}
                  onToggleFavorite={handleToggleFavorite}
                />
              );
            })}
          </ScrollView>
        )}

        {/* Capa de resultados de búsqueda: no desmonta el pager inferior */}
        {isSearching && (
          <View style={styles.searchOverlay}>
            <FlatList
              key={`search-${viewMode}`}
              data={searchResults}
              keyExtractor={item => `search_${item.id}`}
              renderItem={renderSearchItem}
              numColumns={viewMode === 'grid' ? 2 : 1}
              getItemLayout={searchGetItemLayout}
              contentContainerStyle={styles.listContent}
              columnWrapperStyle={
                viewMode === 'grid' ? styles.columnWrapper : undefined
              }
              initialNumToRender={12}
              maxToRenderPerBatch={10}
              windowSize={5}
              removeClippedSubviews
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyIcon}>📻</Text>
                  <Text style={styles.emptyTitle}>No se encontraron emisoras</Text>
                  <Text style={styles.emptySubtitle}>
                    Prueba buscando con otro nombre, dial o departamento.
                  </Text>
                  <TouchableOpacity
                    style={styles.emptyResetBtn}
                    onPress={() => setSearchQuery('')}
                  >
                    <Text style={styles.emptyResetText}>Limpiar búsqueda</Text>
                  </TouchableOpacity>
                </View>
              }
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  contentArea: {
    flex: 1,
    position: 'relative',
  },
  pageWrap: {
    flex: 1,
  },
  hiddenPager: {
    opacity: 0,
  },
  searchOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerEmoji: {
    fontSize: 32,
    marginRight: SPACING.sm,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  batteryBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(22, 16, 46, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  batteryBtnText: {
    fontSize: 16,
  },
  searchContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(20, 15, 42, 0.88)',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    height: 44,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  searchIcon: {
    fontSize: 16,
    marginRight: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13,
    padding: 0,
  },
  clearButton: {
    padding: SPACING.xs,
  },
  clearIcon: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: 'bold',
  },
  viewToggleBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(20, 15, 42, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewToggleIcon: {
    fontSize: 18,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  nowTunedContainer: {
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  nowTunedCard: {
    borderRadius: RADIUS.lg,
  },
  nowTunedInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.sm + 4,
    backgroundColor: 'rgba(18, 13, 38, 0.92)',
  },
  nowTunedArtworkWrap: {
    marginRight: SPACING.sm + 2,
  },
  nowTunedLeft: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  livePulseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  livePulseDot: {
    fontSize: 10,
    marginRight: 4,
  },
  livePulseText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.brandCoral,
    letterSpacing: 0.5,
  },
  nowTunedTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  nowTunedArtist: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  nowTunedPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.brandCoral,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.brandCoral,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 4,
  },
  nowTunedPlayIcon: {
    fontSize: 18,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 94, 87, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 94, 87, 0.55)',
  },
  errorBannerIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#FFD7D4',
    fontWeight: '600',
  },
  errorDismissBtn: {
    marginLeft: 8,
    padding: 4,
  },
  errorDismissText: {
    fontSize: 14,
    color: '#FFD7D4',
    fontWeight: '700',
  },
  genreListWrapper: {
    paddingBottom: SPACING.sm,
  },
  genreScrollContent: {
    paddingHorizontal: SPACING.md,
    gap: 8,
  },
  genrePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(20, 15, 42, 0.80)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  genrePillActive: {
    backgroundColor: COLORS.brandCoral,
    borderColor: COLORS.brandCoral,
  },
  genrePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  genrePillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  deptHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(18, 13, 38, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  deptBackArrow: {
    fontSize: 18,
    color: COLORS.textPrimary,
    marginRight: SPACING.sm,
    fontWeight: '700',
  },
  deptHeaderTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  deptChangeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandCoral,
  },
  listContent: {
    paddingHorizontal: SPACING.sm,
    paddingBottom: 95,
  },
  deptColumnWrapper: {
    justifyContent: 'flex-start',
    paddingHorizontal: SPACING.xs,
  },
  deptCol: {
    width: '33.33%',
    padding: 4,
  },
  deptCardInner: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xs,
    backgroundColor: 'rgba(18, 13, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: RADIUS.md,
    alignItems: 'center',
    minHeight: 118,
    justifyContent: 'center',
  },
  deptShield: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  deptShieldText: {
    fontSize: 15,
    fontWeight: '800',
  },
  deptName: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  deptCount: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 3,
    textAlign: 'center',
  },
  listRowWrap: {
    paddingHorizontal: SPACING.xs,
    marginBottom: 5,
  },
  deptListInner: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: 'rgba(18, 13, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: RADIUS.md,
  },
  deptShieldSmall: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  deptShieldTextSmall: {
    fontSize: 12,
    fontWeight: '800',
  },
  deptListCount: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  stationListInner: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: 'rgba(18, 13, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: RADIUS.md,
  },
  compactLogoWrap: {
    position: 'relative',
    marginRight: 10,
  },
  compactInfo: {
    flex: 1,
    marginRight: 8,
  },
  listTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  compactSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  listLivePill: {
    backgroundColor: COLORS.brandCoral,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.xs,
  },
  listLiveText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  compactFavBtn: {
    padding: 4,
  },
  compactHeart: {
    fontSize: 14,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
  },
  cardCol: {
    flex: 1,
    margin: 6,
    maxWidth: '48%',
  },
  stationCardInner: {
    padding: SPACING.md,
    backgroundColor: 'rgba(18, 13, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    minHeight: 180,
    justifyContent: 'space-between',
  },
  stationCardInnerActive: {
    backgroundColor: 'rgba(28, 18, 52, 0.94)',
    borderColor: 'rgba(255, 94, 87, 0.75)',
  },
  cardHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  dialBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    maxWidth: '75%',
  },
  dialText: {
    fontSize: 10,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  favoriteButton: {
    padding: 2,
  },
  favoriteHeart: {
    fontSize: 15,
  },
  logoContainer: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: SPACING.xs,
    position: 'relative',
    overflow: 'hidden',
  },
  logoWhiteSurface: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFallback: {
    backgroundColor: 'rgba(255, 94, 87, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 94, 87, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFallbackText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  logoFallbackTextSmall: {
    fontSize: 13,
  },
  playingWaveBadge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 94, 87, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  playingDot: {
    fontSize: 8,
    marginRight: 2,
  },
  playingText: {
    fontSize: 8,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    width: '100%',
    alignItems: 'center',
    marginTop: 4,
  },
  stationName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  stationCity: {
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 2,
  },
  stationGenre: {
    fontSize: 10,
    color: COLORS.brandCoral,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxl,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: SPACING.sm,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  emptySubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyResetBtn: {
    marginTop: SPACING.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
  },
  emptyResetText: {
    color: COLORS.brandCoral,
    fontSize: 12,
    fontWeight: '700',
  },
});
