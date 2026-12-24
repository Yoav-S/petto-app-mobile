import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { LocateFixed } from 'lucide-react-native';
import type MapViewType from 'react-native-maps';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import PlaceCard from '@/components/business/PlaceCard';
import { PlaceCardSkeletons } from '@/components/business/PlaceCardSkeleton';
import { HEADER_ICON_BTN_SHADOW } from '@/components/ui/HeaderIconButton';
import MapSearchHeader, { type MapChip } from '@/components/map/MapSearchHeader';
import MapCategorySheet from '@/components/map/MapCategorySheet';
import MapSheet, { type SheetSnap } from '@/components/map/MapSheet';
import MapPlacePreview from '@/components/map/MapPlacePreview';
import MapNoticeBanner, { type MapNoticeKind } from '@/components/map/MapNoticeBanner';
import { ClusterMarkerView, useMarkerTracking, usePlaceMarkerImage, useUserLocationImage } from '@/components/map/MapMarkers';
import {
  PLACE_MARKER_ANCHOR,
  PLACE_MARKER_CANVAS_H,
  PLACE_MARKER_CANVAS_W,
  markerZoomScale,
} from '@/components/map/placeMarkerImage';
import { Maps, mapProvider, themedMapProps } from '@/components/map/nativeMap';
import { peekLocation, requestLocation, watchUserLocation, type LocationAccess } from '@/components/map/deviceLocation';
import {
  listPlaces,
  readLastNearbyCoords,
  rememberNearbyCoords,
  type BusinessCategory,
  type BusinessPlace,
} from '@/services/places';
import { formatPlaceCount } from '@/utils/localeFormat';
import { isServiceArea } from '@/utils/locationModel';
import { placeCategoryChipLabel, placeCategoryLabel } from '@/utils/placeCategoryLabel';
import {
  clusterPoints,
  distanceKm,
  movedAway,
  regionAround,
  regionForPoints,
  type LatLng,
  type MapRegion,
} from '@/utils/mapGeo';

const MAP_LIMIT = 200;
const SEARCH_DEBOUNCE_MS = 350;
const TOP_RATED = 4;

type Availability = 'open_now' | 'h24' | 'top_rated';
const AVAILABILITY: Availability[] = ['open_now', 'h24', 'top_rated'];
const AVAILABILITY_LABEL: Record<Availability, string> = {
  open_now: 'map.filter_open_now',
  h24: 'map.filter_24_7',
  top_rated: 'map.filter_top_rated',
};
const CATEGORIES: BusinessCategory[] = [
  'veterinarian',
  'groomer',
  'pet_store',
  'pharmacy',
  'pet_friendly',
  'pet_sitter',
  'dog_walker',
  'animal_shelter',
  'dog_trainer',
];

function isOfflineError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /network request failed|failed to fetch|network error|timed out|internet/i.test(message);
}

/** Search, filters, camera and sheet state survive leaving the map and coming back. */
let saved: {
  query: string;
  categories: BusinessCategory[];
  availability: Availability[];
  region: MapRegion | null;
  fetchCenter: LatLng | null;
  snap: SheetSnap;
} | null = null;

function readSavedAvailability(value: Availability[] | undefined): Availability[] {
  return (value ?? []).filter((item): item is Availability => AVAILABILITY.includes(item));
}

type MapItem = BusinessPlace & { point: LatLng | null; km: number | null };

/** A query that names a service ("groom", "וטרינר") filters by that category instead of by business name. */
function categoryForQuery(query: string): BusinessCategory | null {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length < 3) return null;
  return CATEGORIES.find((category) =>
    placeCategoryLabel(category).toLocaleLowerCase().includes(needle)
    || placeCategoryChipLabel(category).toLocaleLowerCase().includes(needle),
  ) ?? null;
}

function pointOf(place: BusinessPlace): LatLng | null {
  // Service-area businesses must not get storefront pins (even if coords exist).
  if (isServiceArea(place)) return null;
  if (typeof place.latitude !== 'number' || typeof place.longitude !== 'number') return null;
  return { latitude: place.latitude, longitude: place.longitude };
}

/** One card per business: its branch closest to the user (or the first the server sent). */
function byBusiness(items: BusinessPlace[], user: LatLng | null): MapItem[] {
  const best = new Map<string, MapItem>();
  for (const place of items) {
    const point = pointOf(place);
    const km = user && point ? Math.round(distanceKm(user, point) * 10) / 10 : user ? place.distance_km : null;
    const item: MapItem = { ...place, point, km, distance_km: km };
    const current = best.get(place.id);
    if (!current || (item.km != null && (current.km == null || item.km < current.km))) {
      best.set(place.id, item);
    }
  }
  return [...best.values()];
}

function PlaceMarker({
  item,
  selected,
  zoom,
  onPress,
}: {
  item: MapItem & { point: LatLng };
  selected: boolean;
  zoom: number;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const image = usePlaceMarkerImage(item.image, zoom);
  if (!Maps) return null;
  return (
    <Maps.Marker
      identifier={item.id}
      coordinate={item.point}
      anchor={PLACE_MARKER_ANCHOR}
      image={image}
      tracksViewChanges={false}
      style={styles.placeMarker}
      zIndex={selected ? 10 : 1}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
    />
  );
}

function ClusterMarker({ center, count, onPress }: { center: LatLng; count: number; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const [tracking] = useMarkerTracking(count);
  if (!Maps) return null;
  return (
    <Maps.Marker
      identifier={`cluster-${center.latitude}-${center.longitude}-${count}`}
      coordinate={center}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracking}
      style={styles.clusterMarker}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
    >
      <ClusterMarkerView count={count} />
    </Maps.Marker>
  );
}

export default function MapExplore() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const colors = useColors();
  const { isDark } = useTheme();
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const mapRef = useRef<MapViewType>(null);

  const [frameHeight, setFrameHeight] = useState(0);
  const [headerBottom, setHeaderBottom] = useState(0);
  const [query, setQuery] = useState(saved?.query ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(saved?.query ?? '');
  const [categories, setCategories] = useState<BusinessCategory[]>(saved?.categories ?? []);
  const [availability, setAvailability] = useState<Availability[]>(
    () => readSavedAvailability(saved?.availability),
  );
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [snap, setSnap] = useState<SheetSnap>(saved?.snap ?? 'standard');
  const [access, setAccess] = useState<LocationAccess | null>(null);
  const [user, setUser] = useState<LatLng | null>(null);
  const [region, setRegion] = useState<MapRegion | null>(saved?.region ?? null);
  const [fetchCenter, setFetchCenter] = useState<LatLng | null>(saved?.fetchCenter ?? null);
  const [located, setLocated] = useState(false);
  const [raw, setRaw] = useState<BusinessPlace[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorKind, setErrorKind] = useState<'offline' | 'data' | null>(null);
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sheetTop = useSharedValue(0);
  const framedRef = useRef(Boolean(saved?.region));

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    saved = { query, categories, availability, region, fetchCenter, snap };
  }, [availability, categories, fetchCenter, query, region, snap]);

  const refreshLocationAccess = useCallback(async () => {
    const result = await peekLocation();
    setAccess(result.access);
    if (result.access !== 'granted') {
      setUser(null);
      return result;
    }
    const here = result.coords ?? readLastNearbyCoords();
    if (here) {
      setUser(here);
      rememberNearbyCoords(here);
    }
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    void refreshLocationAccess().then((result) => {
      if (!active) return;
      const here = result.coords ?? (result.access === 'granted' ? readLastNearbyCoords() : null);
      setFetchCenter((current) => current ?? here ?? readLastNearbyCoords());
      setRegion((current) => {
        if (current) return current;
        const start = here ?? readLastNearbyCoords();
        if (start) framedRef.current = true;
        return start ? regionAround(start) : null;
      });
      setLocated(true);
    });
    let stopWatch: (() => void) | undefined;
    void watchUserLocation((here) => {
      if (!active) return;
      setAccess('granted');
      setUser(here);
    }).then((stop) => {
      if (!active) stop();
      else stopWatch = stop;
    });
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshLocationAccess();
    });
    return () => {
      active = false;
      stopWatch?.();
      appSub.remove();
    };
  }, [refreshLocationAccess]);

  const queryCategory = useMemo(() => categoryForQuery(debouncedQuery), [debouncedQuery]);
  const serverQuery = queryCategory ? '' : debouncedQuery;

  useEffect(() => {
    if (!located) return;
    let active = true;
    setStatus('loading');
    setErrorKind(null);
    listPlaces({
      latitude: fetchCenter?.latitude,
      longitude: fetchCenter?.longitude,
      query: serverQuery,
      limit: MAP_LIMIT,
    })
      .then((page) => {
        if (!active) return;
        setRaw(page.items);
        setErrorKind(null);
        setStatus('ready');
      })
      .catch((error) => {
        if (!active) return;
        setErrorKind(isOfflineError(error) ? 'offline' : 'data');
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [fetchCenter, located, reload, serverQuery]);

  const results = useMemo(() => {
    let list = byBusiness(raw, user);
    const wantedCats = queryCategory
      ? Array.from(new Set([...categories, queryCategory]))
      : categories;
    if (wantedCats.length) {
      list = list.filter((item) =>
        wantedCats.some(
          (wanted) => item.category === wanted || item.categories?.includes(wanted),
        ),
      );
    }
    if (availability.includes('open_now')) list = list.filter((item) => item.open_now || item.open_24_7);
    if (availability.includes('h24')) list = list.filter((item) => item.open_24_7);
    if (availability.includes('top_rated')) {
      list = list
        .filter((item) => typeof item.rating === 'number' && item.rating >= TOP_RATED)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    } else if (user) {
      list = [...list].sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
    }
    return list;
  }, [availability, categories, queryCategory, raw, user]);

  const locationBlocked = access === 'denied';
  const sheetResults = useMemo(
    () => (status === 'ready' && !locationBlocked ? results : []),
    [locationBlocked, results, status],
  );
  const mapResults = useMemo(
    () => (locationBlocked || status === 'error' ? [] : results),
    [locationBlocked, results, status],
  );

  const onMap = useMemo(
    () => mapResults.filter((item): item is MapItem & { point: LatLng } => item.point != null),
    [mapResults],
  );

  // No location and nothing saved: frame whatever the first load returned.
  useEffect(() => {
    if (framedRef.current || status !== 'ready' || !onMap.length) return;
    const next = regionForPoints(onMap.map((item) => item.point));
    if (!next) return;
    framedRef.current = true;
    setRegion(next);
    mapRef.current?.animateToRegion(next, 0);
  }, [onMap, status]);

  const clusters = useMemo(
    () => (region ? clusterPoints(onMap, (item) => item.point, region, width) : []),
    [onMap, region, width],
  );
  const zoomScale = markerZoomScale(region?.latitudeDelta);
  const userLocationImage = useUserLocationImage(zoomScale);

  const selected = useMemo(
    () => mapResults.find((item) => item.id === selectedId) ?? null,
    [mapResults, selectedId],
  );

  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selected, selectedId]);

  useFocusEffect(
    useCallback(() => {
      void refreshLocationAccess();
      if (!selectedId) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setSelectedId(null);
        return true;
      });
      return () => sub.remove();
    }, [refreshLocationAccess, selectedId]),
  );

  const focusPoint = useCallback((point: LatLng) => {
    const delta = region?.latitudeDelta ?? 0.04;
    mapRef.current?.animateToRegion(
      {
        latitude: point.latitude - delta * 0.18,
        longitude: point.longitude,
        latitudeDelta: delta,
        longitudeDelta: region?.longitudeDelta ?? delta,
      },
      260,
    );
  }, [region]);

  const select = useCallback((item: MapItem) => {
    setSelectedId(item.id);
    if (item.point) focusPoint(item.point);
  }, [focusPoint]);

  const openDetail = useCallback((item: MapItem) => {
    router.push({
      pathname: '/business/[id]',
      params: {
        id: item.id,
        locationId: item.location_id ?? '',
        name: item.name,
        image: item.image ?? '',
        category: item.category,
        distance: item.km != null ? String(item.km) : '',
        rating: typeof item.rating === 'number' ? String(item.rating) : '',
        openNow: item.open_now ? '1' : '0',
        open247: item.open_24_7 ? '1' : '0',
        lat: user ? String(user.latitude) : '',
        lng: user ? String(user.longitude) : '',
        origin: 'map',
      },
    } as never);
  }, [router, user]);

  const askLocation = useCallback(async (): Promise<LatLng | null> => {
    const result = await requestLocation();
    setAccess(result.access);
    if (result.coords) {
      setUser(result.coords);
      rememberNearbyCoords(result.coords);
    }
    return result.coords;
  }, []);

  const recenter = useCallback(async () => {
    const here = user ?? (await askLocation());
    if (!here) return;
    const next = regionAround(here);
    mapRef.current?.animateToRegion(next, 300);
    setFetchCenter((current) => (current && !movedAway(next, current) ? current : here));
  }, [askLocation, user]);

  const toggleAvailability = useCallback((key: Availability) => {
    setAvailability((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }, []);

  const chips: MapChip[] = [
    {
      key: 'all',
      label: t('map.filter_all'),
      active: categories.length === 0,
      chevron: true,
      onPress: () => setCategorySheetOpen(true),
    },
    ...categories.map((key) => ({
      key,
      label: placeCategoryChipLabel(key),
      active: true,
      onPress: () => setCategories((current) => current.filter((item) => item !== key)),
    })),
    ...AVAILABILITY.map((key) => ({
      key,
      label: t(AVAILABILITY_LABEL[key]),
      active: availability.includes(key),
      onPress: () => toggleAvailability(key),
    })),
  ];

  const filtered = Boolean(query.trim() || categories.length || availability.length);
  const clearAll = () => {
    setQuery('');
    setCategories([]);
    setAvailability([]);
  };

  const showSearchArea = Boolean(
    region && fetchCenter && movedAway(region, fetchCenter) && !selected && status !== 'loading',
  );

  const notice = useMemo((): {
    kind: MapNoticeKind;
    title: string;
    body: string;
    action: string;
    onAction: () => void;
  } | null => {
    if (selected) return null;
    // Location-off should still show while places are loading.
    if (access === 'denied') {
      return {
        kind: 'location_denied',
        title: t('map.notice_location_title'),
        body: t('map.notice_location_body'),
        action: t('map.notice_location_action'),
        onAction: () => {
          void Linking.openSettings();
        },
      };
    }
    if (status === 'loading') return null;
    if (status === 'error' && errorKind === 'offline') {
      return {
        kind: 'offline',
        title: t('map.notice_offline_title'),
        body: t('map.notice_offline_body'),
        action: t('map.notice_offline_action'),
        onAction: () => setReload((value) => value + 1),
      };
    }
    if (status === 'error') {
      return {
        kind: 'data_error',
        title: t('map.notice_data_error_title'),
        body: t('map.notice_data_error_body'),
        action: t('map.notice_data_error_action'),
        onAction: () => setReload((value) => value + 1),
      };
    }
    if (status === 'ready' && results.length === 0) {
      if (filtered) {
        return {
          kind: 'empty_nearby',
          title: t('map.empty_title'),
          body: t('map.empty_body'),
          action: t('map.clear_filters'),
          onAction: clearAll,
        };
      }
      return {
        kind: 'empty_nearby',
        title: t('map.notice_empty_nearby_title'),
        body: t('map.notice_empty_nearby_body'),
        action: t('map.notice_empty_nearby_action'),
        onAction: () => {
          if (!region) return;
          setFetchCenter({ latitude: region.latitude, longitude: region.longitude });
        },
      };
    }
    return null;
    // Locale drives translated notice copy on language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access, errorKind, filtered, isRTL, region, results.length, selected, status]);

  useEffect(() => {
    if (!notice) return;
    setSnap('down');
  }, [notice?.kind]);

  const recenterStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTop.value - 60 }],
    opacity: sheetTop.value <= headerBottom + 80 ? 0 : 1,
  }), [headerBottom]);

  // Sheet stays empty on these notices — the map banner carries the message.
  const emptyState = status === 'loading' && !locationBlocked ? (
    <PlaceCardSkeletons count={2} />
  ) : (
    <View style={styles.state} />
  );

  const head = (
    <Text style={styles.count} numberOfLines={1}>
      {status === 'loading' && !raw.length && !locationBlocked
        ? t('common.loading')
        : !locationBlocked && status !== 'error' && results.length
          ? formatPlaceCount(results.length)
          : t('map.no_results')}
    </Text>
  );

  return (
    <View
      style={styles.screen}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.height);
        setFrameHeight((current) => (current === next ? current : next));
      }}
    >
      <Maps.default
          ref={mapRef}
          provider={mapProvider()}
          style={styles.map}
          initialRegion={region ?? regionAround(readLastNearbyCoords() ?? { latitude: 32.0853, longitude: 34.7818 })}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          onRegionChangeComplete={(next) => setRegion(next)}
          onPress={(event) => {
            // iOS also reports marker taps here.
            if (event.nativeEvent.action === 'marker-press') return;
            setSelectedId(null);
          }}
          {...themedMapProps(isDark)}
        >
          {clusters.map((cluster) => {
            if (cluster.items.length === 1) {
              const item = cluster.items[0];
              return (
                <PlaceMarker
                  key={item.id}
                  item={item}
                  selected={item.id === selectedId}
                  zoom={zoomScale}
                  onPress={() => select(item)}
                />
              );
            }
            return (
              <ClusterMarker
                key={`cluster-${cluster.key}-${cluster.items.length}`}
                center={cluster.center}
                count={cluster.items.length}
                onPress={() => {
                  const next = regionForPoints(cluster.items.map((item) => item.point));
                  if (next) mapRef.current?.animateToRegion(next, 300);
                }}
              />
            );
          })}
          {user ? (
            <Maps.Marker
              identifier="user-location"
              coordinate={user}
              anchor={{ x: 0.5, y: 0.5 }}
              image={userLocationImage}
              zIndex={0}
              tappable={false}
              tracksViewChanges={false}
            />
          ) : null}
        </Maps.default>

      <MapSearchHeader
        top={insets.top}
        query={query}
        onChangeQuery={setQuery}
        onBack={() => router.back()}
        chips={chips}
        onLayoutHeight={(bottom) => setHeaderBottom((current) => (current === bottom ? current : bottom))}
      />

      {headerBottom > 0 && notice && !selected ? (
        <View style={[styles.floatStack, { top: headerBottom + 16, direction: 'ltr' }]} pointerEvents="box-none">
          <MapNoticeBanner
            kind={notice.kind}
            title={notice.title}
            body={notice.body}
            action={notice.action}
            onAction={notice.onAction}
          />
        </View>
      ) : null}

      {headerBottom > 0 && showSearchArea && !notice && !selected && snap !== 'up' ? (
        <View style={[styles.floatStack, { top: headerBottom + 4 }]} pointerEvents="box-none">
          <Pressable
            style={styles.floatPill}
            onPress={() => region && setFetchCenter({ latitude: region.latitude, longitude: region.longitude })}
            accessibilityRole="button"
          >
            <Text style={styles.floatPillText}>{t('map.search_this_area')}</Text>
          </Pressable>
        </View>
      ) : null}

      {headerBottom > 0 && frameHeight > 0 ? (
        <Animated.View
          style={[styles.recenter, isRTL ? styles.recenterRtl : styles.recenterLtr, recenterStyle]}
          pointerEvents="box-none"
        >
          <Pressable
            style={styles.recenterButton}
            onPress={() => void recenter()}
            accessibilityRole="button"
            accessibilityLabel={t('map.recenter')}
          >
            <LocateFixed size={22} color={colors.primaryText} />
          </Pressable>
        </Animated.View>
      ) : null}

      {frameHeight > 0 && !selected ? (
        <MapSheet
          frameHeight={frameHeight}
          topLimit={headerBottom > 0 ? headerBottom : Math.round(insets.top + 110)}
          bottomInset={insets.bottom}
          snap={snap}
          onSnapChange={setSnap}
          sheetTop={sheetTop}
          head={head}
          data={sheetResults}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PlaceCard place={item} onPress={() => select(item)} />}
          ListEmptyComponent={emptyState}
        />
      ) : null}

      {selected ? (
        <MapPlacePreview bottomInset={insets.bottom}>
          <PlaceCard place={selected} onPress={() => openDetail(selected)} />
        </MapPlacePreview>
      ) : null}

      <MapCategorySheet
        visible={categorySheetOpen}
        selected={categories}
        onClose={() => setCategorySheetOpen(false)}
        onApply={(next) => {
          setCategories(next);
          setCategorySheetOpen(false);
        }}
      />
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.background,
    },
    map: {
      ...StyleSheet.absoluteFillObject,
    },
    placeMarker: {
      width: PLACE_MARKER_CANVAS_W,
      height: PLACE_MARKER_CANVAS_H,
    },
    clusterMarker: {
      width: 48,
      height: 48,
    },
    mapFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
      backgroundColor: c.background,
    },
    count: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
      textAlign: 'center',
    },
    floatStack: {
      position: 'absolute',
      left: 0,
      right: 0,
      zIndex: 6,
      elevation: 13,
      alignItems: 'center',
      gap: 8,
    },
    floatPill: {
      height: 36,
      borderRadius: 18,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
      ...HEADER_ICON_BTN_SHADOW,
    },
    floatPillText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.brand,
    },
    recenter: {
      position: 'absolute',
      top: 0,
      zIndex: 3,
    },
    recenterLtr: {
      right: 20,
    },
    recenterRtl: {
      left: 20,
    },
    recenterButton: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.iconChip,
      ...HEADER_ICON_BTN_SHADOW,
    },
    state: {
      alignItems: 'center',
      paddingTop: 24,
      paddingHorizontal: 12,
      gap: 8,
    },
    stateTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 18,
      lineHeight: 24,
      color: c.primaryText,
      textAlign: 'center',
    },
    stateBody: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      textAlign: 'center',
    },
    stateButton: {
      marginTop: 8,
      height: 44,
      borderRadius: 12,
      paddingHorizontal: 18,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: c.button.primaryBg,
    },
    stateButtonText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.button.primaryText,
    },
  });
}
