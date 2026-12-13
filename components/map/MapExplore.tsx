import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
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
import { LocateFixed, MapPinOff, RotateCw } from 'lucide-react-native';
import type MapViewType from 'react-native-maps';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import PlaceCard from '@/components/business/PlaceCard';
import { PlaceCardSkeletons } from '@/components/business/PlaceCardSkeleton';
import { HEADER_ICON_BTN_SHADOW } from '@/components/ui/HeaderIconButton';
import MapSearchHeader, { type MapChip } from '@/components/map/MapSearchHeader';
import MapSheet, { SHEET_HEAD, type SheetSnap } from '@/components/map/MapSheet';
import MapPlacePreview from '@/components/map/MapPlacePreview';
import { ClusterMarkerView, PlaceMarkerView, useMarkerTracking } from '@/components/map/MapMarkers';
import { Maps, themedMapProps } from '@/components/map/nativeMap';
import { peekLocation, requestLocation, type LocationAccess } from '@/components/map/deviceLocation';
import {
  listPlaces,
  readLastNearbyCoords,
  rememberNearbyCoords,
  type BusinessCategory,
  type BusinessPlace,
} from '@/services/places';
import { formatPlaceCount } from '@/utils/localeFormat';
import { placeCategoryChipLabel, placeCategoryLabel } from '@/utils/placeCategoryLabel';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';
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
const NEAR_ME_KM = 10;
const TOP_RATED = 4;

type Availability = 'open_now' | 'h24' | 'near_me' | 'top_rated';
const AVAILABILITY: Availability[] = ['open_now', 'h24', 'near_me', 'top_rated'];
const AVAILABILITY_LABEL: Record<Availability, string> = {
  open_now: 'map.filter_open_now',
  h24: 'map.filter_24_7',
  near_me: 'map.filter_near_me',
  top_rated: 'map.filter_top_rated',
};
const CATEGORIES: BusinessCategory[] = ['veterinarian', 'groomer', 'pet_store', 'pet_friendly', 'pharmacy'];

/** Search, filters, camera and sheet state survive leaving the map and coming back. */
let saved: {
  query: string;
  category: BusinessCategory | null;
  availability: Availability[];
  region: MapRegion | null;
  fetchCenter: LatLng | null;
  snap: SheetSnap;
} | null = null;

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
  onPress,
}: {
  item: MapItem & { point: LatLng };
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const [tracking, loaded] = useMarkerTracking(selected, item.image);
  if (!Maps) return null;
  return (
    <Maps.Marker
      coordinate={item.point}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracking}
      style={styles.placeMarker}
      zIndex={selected ? 10 : 1}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
    >
      <PlaceMarkerView image={item.image} selected={selected} onImageLoad={loaded} />
    </Maps.Marker>
  );
}

function ClusterMarker({ center, count, onPress }: { center: LatLng; count: number; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const [tracking] = useMarkerTracking(count);
  if (!Maps) return null;
  return (
    <Maps.Marker
      coordinate={center}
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
  const [category, setCategory] = useState<BusinessCategory | null>(saved?.category ?? null);
  const [availability, setAvailability] = useState<Availability[]>(saved?.availability ?? []);
  const [snap, setSnap] = useState<SheetSnap>(saved?.snap ?? 'standard');
  const [access, setAccess] = useState<LocationAccess | null>(null);
  const [user, setUser] = useState<LatLng | null>(null);
  const [region, setRegion] = useState<MapRegion | null>(saved?.region ?? null);
  const [fetchCenter, setFetchCenter] = useState<LatLng | null>(saved?.fetchCenter ?? null);
  const [located, setLocated] = useState(false);
  const [raw, setRaw] = useState<BusinessPlace[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sheetTop = useSharedValue(0);
  const framedRef = useRef(Boolean(saved?.region));

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    saved = { query, category, availability, region, fetchCenter, snap };
  }, [availability, category, fetchCenter, query, region, snap]);

  useEffect(() => {
    let active = true;
    void peekLocation().then((result) => {
      if (!active) return;
      setAccess(result.access);
      const here = result.coords ?? (result.access === 'granted' ? readLastNearbyCoords() : null);
      if (here) {
        setUser(here);
        rememberNearbyCoords(here);
      }
      setFetchCenter((current) => current ?? here ?? readLastNearbyCoords());
      setRegion((current) => {
        if (current) return current;
        const start = here ?? readLastNearbyCoords();
        if (start) framedRef.current = true;
        return start ? regionAround(start) : null;
      });
      setLocated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const queryCategory = useMemo(() => categoryForQuery(debouncedQuery), [debouncedQuery]);
  const serverQuery = queryCategory ? '' : debouncedQuery;

  useEffect(() => {
    if (!located) return;
    let active = true;
    setStatus('loading');
    listPlaces({
      latitude: fetchCenter?.latitude,
      longitude: fetchCenter?.longitude,
      query: serverQuery,
      limit: MAP_LIMIT,
    })
      .then((page) => {
        if (!active) return;
        setRaw(page.items);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [fetchCenter, located, reload, serverQuery]);

  const results = useMemo(() => {
    let list = byBusiness(raw, user);
    for (const wanted of [category, queryCategory]) {
      if (wanted) {
        list = list.filter((item) => item.category === wanted || item.categories?.includes(wanted));
      }
    }
    if (availability.includes('open_now')) list = list.filter((item) => item.open_now || item.open_24_7);
    if (availability.includes('h24')) list = list.filter((item) => item.open_24_7);
    if (availability.includes('near_me')) list = list.filter((item) => item.km != null && item.km <= NEAR_ME_KM);
    if (availability.includes('top_rated')) {
      list = list
        .filter((item) => typeof item.rating === 'number' && item.rating >= TOP_RATED)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    } else if (user) {
      list = [...list].sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
    }
    return list;
  }, [availability, category, queryCategory, raw, user]);

  const onMap = useMemo(
    () => results.filter((item): item is MapItem & { point: LatLng } => item.point != null),
    [results],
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

  const selected = useMemo(
    () => results.find((item) => item.id === selectedId) ?? null,
    [results, selectedId],
  );

  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selected, selectedId]);

  useFocusEffect(
    useCallback(() => {
      if (!selectedId) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setSelectedId(null);
        return true;
      });
      return () => sub.remove();
    }, [selectedId]),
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

  const toggleAvailability = useCallback(async (key: Availability) => {
    const on = availability.includes(key);
    if (!on && key === 'near_me' && !user) {
      const here = await askLocation();
      if (!here) return;
      setFetchCenter(here);
      mapRef.current?.animateToRegion(regionAround(here), 300);
    }
    setAvailability((current) => (on ? current.filter((item) => item !== key) : [...current, key]));
  }, [askLocation, availability, user]);

  const chips: MapChip[] = [
    {
      key: 'all',
      label: t('map.filter_all'),
      active: category == null,
      onPress: () => setCategory(null),
    },
    ...AVAILABILITY.map((key) => ({
      key,
      label: t(AVAILABILITY_LABEL[key]),
      active: availability.includes(key),
      onPress: () => void toggleAvailability(key),
    })),
    ...CATEGORIES.map((key) => ({
      key,
      label: placeCategoryLabel(key),
      active: category === key,
      onPress: () => setCategory((current) => (current === key ? null : key)),
    })),
  ];

  const filtered = Boolean(query.trim() || category || availability.length);
  const clearAll = () => {
    setQuery('');
    setCategory(null);
    setAvailability([]);
  };

  const showSearchArea = Boolean(
    region && fetchCenter && movedAway(region, fetchCenter) && !selected && status !== 'loading',
  );

  const recenterStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTop.value - 60 }],
    opacity: sheetTop.value <= headerBottom + 80 ? 0 : 1,
  }), [headerBottom]);

  const copyAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);

  const emptyState = status === 'loading' ? (
    <PlaceCardSkeletons count={2} />
  ) : status === 'error' ? (
    <View style={styles.state}>
      <Text style={styles.stateTitle}>{t('map.error_title')}</Text>
      <Pressable style={[styles.stateButton, rowDir]} onPress={() => setReload((value) => value + 1)}>
        <RotateCw size={16} color={colors.button.primaryText} />
        <Text style={styles.stateButtonText}>{t('common.retry')}</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.state}>
      <Text style={styles.stateTitle}>{t('map.empty_title')}</Text>
      <Text style={styles.stateBody}>{t('map.empty_body')}</Text>
      {filtered ? (
        <Pressable style={styles.stateButton} onPress={clearAll}>
          <Text style={styles.stateButtonText}>{t('map.clear_filters')}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const head = (
    <Text style={styles.count} numberOfLines={1}>
      {status === 'loading' && !raw.length ? t('common.loading') : formatPlaceCount(results.length)}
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
      {Maps && located ? (
        <Maps.default
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={region ?? undefined}
          showsUserLocation={access === 'granted'}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          mapPadding={{ top: headerBottom, right: 0, bottom: SHEET_HEAD + insets.bottom, left: 0 }}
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
        </Maps.default>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.mapFallback]}>
          {Maps ? (
            <ActivityIndicator color={colors.brand} />
          ) : (
            <Text style={styles.stateBody}>{t('map.unavailable')}</Text>
          )}
        </View>
      )}

      <MapSearchHeader
        top={insets.top}
        query={query}
        onChangeQuery={setQuery}
        onBack={() => router.back()}
        chips={chips}
        onLayoutHeight={(bottom) => setHeaderBottom((current) => (current === bottom ? current : bottom))}
      />

      {headerBottom > 0 && (showSearchArea || access === 'denied') && !selected && snap !== 'up' ? (
        <View style={[styles.floatStack, { top: headerBottom + 4 }]} pointerEvents="box-none">
          {showSearchArea ? (
            <Pressable
              style={styles.floatPill}
              onPress={() => region && setFetchCenter({ latitude: region.latitude, longitude: region.longitude })}
              accessibilityRole="button"
            >
              <Text style={styles.floatPillText}>{t('map.search_this_area')}</Text>
            </Pressable>
          ) : null}
          {access === 'denied' ? (
            <Pressable
              style={[styles.floatPill, styles.denied, rowDir]}
              onPress={() => void recenter()}
              accessibilityRole="button"
            >
              <MapPinOff size={16} color={colors.secondaryText} />
              <Text style={[styles.deniedText, copyAlign]} numberOfLines={1}>
                {t('map.location_off')}
              </Text>
              <Text style={styles.deniedAction}>{t('map.turn_on')}</Text>
            </Pressable>
          ) : null}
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

      {frameHeight > 0 ? (
        <MapSheet
          frameHeight={frameHeight}
          topLimit={headerBottom > 0 ? headerBottom : Math.round(insets.top + 110)}
          bottomInset={insets.bottom}
          snap={snap}
          onSnapChange={setSnap}
          sheetTop={sheetTop}
          head={head}
          data={status === 'ready' ? results : []}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PlaceCard place={item} onPress={() => select(item)} />}
          ListEmptyComponent={emptyState}
        />
      ) : null}

      {selected ? (
        <MapPlacePreview
          top={headerBottom}
          bottomInset={insets.bottom}
          onDismiss={() => setSelectedId(null)}
        >
          <PlaceCard place={selected} onPress={() => openDetail(selected)} />
        </MapPlacePreview>
      ) : null}
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.background,
    },
    placeMarker: {
      width: 56,
      height: 56,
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
      lineHeight: 22,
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
    denied: {
      gap: 8,
      maxWidth: '90%',
    },
    deniedText: {
      flexShrink: 1,
      fontFamily: 'Rubik-Regular',
      fontSize: 13,
      lineHeight: 18,
      color: c.secondaryText,
    },
    deniedAction: {
      fontFamily: 'Rubik-Medium',
      fontSize: 13,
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
