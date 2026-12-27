import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, FlatList, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { type ThemeColors } from '@/constants/theme';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { t } from '@/i18n';
import SettingsHeader from '@/components/settings/SettingsHeader';
import PlaceCard from '@/components/business/PlaceCard';
import WalkerCard, { isDogWalker } from '@/components/business/WalkerCard';
import { PlaceCardSkeletons } from '@/components/business/PlaceCardSkeleton';
import { placeCategoryLabel } from '@/utils/placeCategoryLabel';
import {
  listPlaces,
  PLACE_IMPRESSION_VIEWABILITY,
  placeKey,
  readLastNearbyCoords,
  readNearby,
  rememberNearby,
  rememberNearbyCoords,
  trackVisiblePlaceCards,
  type BusinessCategory,
  type BusinessPlace,
  type NearbyCoords,
} from '@/services/places';

function isCategory(value: string | undefined): value is BusinessCategory {
  return value === 'veterinarian'
    || value === 'groomer'
    || value === 'pharmacy'
    || value === 'pet_friendly'
    || value === 'pet_store'
    || value === 'pet_sitter'
    || value === 'dog_walker'
    || value === 'animal_shelter'
    || value === 'dog_trainer';
}

type LocationModule = typeof import('expo-location');

function locationModule(): LocationModule | null {
  if (!requireOptionalNativeModule('ExpoLocation')) return null;
  return require('expo-location') as LocationModule;
}

function sameSpot(a: NearbyCoords, b: NearbyCoords): boolean {
  return Math.abs(a.latitude - b.latitude) < 0.0002
    && Math.abs(a.longitude - b.longitude) < 0.0002;
}

function openRank(place: BusinessPlace): number {
  if (place.open_now === true) return 0;
  if (place.open_now == null) return 1;
  return 2;
}

function nearestFirst(items: BusinessPlace[]): BusinessPlace[] {
  return [...items].sort((a, b) => {
    const rank = openRank(a) - openRank(b);
    if (rank !== 0) return rank;
    if (a.distance_km == null && b.distance_km == null) return 0;
    if (a.distance_km == null) return 1;
    if (b.distance_km == null) return -1;
    return a.distance_km - b.distance_km;
  });
}

export default function CategoryPlacesScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const category = isCategory(params.category) ? params.category : null;
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const [coords, setCoords] = useState<NearbyCoords | null>(() => readLastNearbyCoords());
  const seed = coords && category ? readNearby(coords, category) : null;
  const [places, setPlaces] = useState<BusinessPlace[]>(() => nearestFirst(seed?.items ?? []));
  const [hasMore, setHasMore] = useState(seed?.hasMore ?? false);
  const [loading, setLoading] = useState(places.length === 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [locationReady, setLocationReady] = useState(coords != null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const placesRef = useRef(places);
  const hasMoreRef = useRef(hasMore);
  const loadingMoreRef = useRef(false);
  const refreshingRef = useRef(false);
  const coordsRef = useRef(coords);
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: { item: BusinessPlace }[] }) => {
      trackVisiblePlaceCards(viewableItems);
    },
  ).current;
  placesRef.current = places;
  hasMoreRef.current = hasMore;
  coordsRef.current = coords;

  const publishCoords = useCallback((next: NearbyCoords) => {
    rememberNearbyCoords(next);
    setCoords((current) => (current && sameSpot(current, next) ? current : next));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const location = locationModule();
    if (!location) {
      setLocationReady(true);
      return;
    }
    void (async () => {
      try {
        const permission = await location.getForegroundPermissionsAsync();
        if (permission.status !== 'granted' || cancelled) return;
        const last = await location.getLastKnownPositionAsync();
        if (cancelled) return;
        if (last) {
          publishCoords({
            latitude: last.coords.latitude,
            longitude: last.coords.longitude,
          });
        }
        const position = await location.getCurrentPositionAsync({
          accuracy: location.Accuracy.Balanced,
        });
        if (cancelled) return;
        publishCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      } catch {
        // Keep the last spot already used for the nearby list.
      } finally {
        if (!cancelled) setLocationReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publishCoords]);

  useEffect(() => {
    if (!category || !locationReady) return;
    let cancelled = false;
    const here = coordsRef.current;
    if (!here) {
      placesRef.current = [];
      hasMoreRef.current = false;
      setPlaces([]);
      setHasMore(false);
      setLoading(false);
      return;
    }
    const refreshing = placesRef.current.length > 0;
    if (!refreshing) setLoading(true);
    refreshingRef.current = true;
    listPlaces({
      latitude: here.latitude,
      longitude: here.longitude,
      offset: 0,
      category,
    })
      .then((page) => {
        if (cancelled) return;
        rememberNearby(here, category, page.items, page.has_more);
        placesRef.current = page.items;
        hasMoreRef.current = page.has_more;
        setPlaces(page.items);
        setHasMore(page.has_more);
      })
      .catch(() => {
        if (!cancelled && placesRef.current.length === 0) setPlaces([]);
      })
      .finally(() => {
        if (cancelled) return;
        refreshingRef.current = false;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, coords, locationReady]);

  const loadMore = useCallback(async () => {
    const here = coordsRef.current;
    if (!category || !here || !hasMoreRef.current || loadingMoreRef.current || refreshingRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const page = await listPlaces({
        latitude: here.latitude,
        longitude: here.longitude,
        offset: placesRef.current.length,
        category,
      });
      const seen = new Set(placesRef.current.map(placeKey));
      const extra = page.items.filter((item) => !seen.has(placeKey(item)));
      const next = extra.length ? [...placesRef.current, ...extra] : placesRef.current;
      const more = extra.length > 0 && page.has_more;
      placesRef.current = next;
      hasMoreRef.current = more;
      rememberNearby(here, category, next, more);
      setPlaces(next);
      setHasMore(more);
    } catch {
      hasMoreRef.current = false;
      setHasMore(false);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [category]);

  const openPlace = (place: BusinessPlace) => {
    router.push({
      pathname: '/business/[id]',
      params: {
        id: place.id,
        locationId: place.location_id ?? '',
        name: place.name,
        image: place.image ?? '',
        category: place.category,
        distance: place.distance_km != null ? String(place.distance_km) : '',
        rating: typeof place.rating === 'number' ? String(place.rating) : '',
        openNow: place.open_now ? '1' : '0',
        open247: place.open_24_7 ? '1' : '0',
        lat: coords ? String(coords.latitude) : '',
        lng: coords ? String(coords.longitude) : '',
      },
    } as never);
  };

  return (
    <View style={styles.screen}>
      {loading && places.length === 0 ? (
        <View style={[styles.skeletons, { paddingTop: headerHeight + 12 }]}>
          <PlaceCardSkeletons />
        </View>
      ) : (
        <FlatList
          data={places}
          keyExtractor={placeKey}
          style={styles.list}
          contentContainerStyle={[styles.listContent, { paddingTop: headerHeight + 12 }]}
          endFillColor={colors.background}
          renderItem={({ item, index }) => (
            isDogWalker(item) || category === 'dog_walker' ? (
              <WalkerCard place={item} onPress={() => openPlace(item)} />
            ) : (
              <PlaceCard
                place={item}
                last={index === places.length - 1 && !loadingMore}
                onPress={() => openPlace(item)}
              />
            )
          )}
          onEndReached={() => {
            if (hasMore) void loadMore();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={loadingMore ? <PlaceCardSkeletons count={1} /> : null}
          ListEmptyComponent={<Text style={styles.empty}>{t('home.near_empty')}</Text>}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={PLACE_IMPRESSION_VIEWABILITY}
        />
      )}
      <View
        style={styles.headerHost}
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.height);
          setHeaderHeight((current) => (current === next ? current : next));
        }}
      >
        <SettingsHeader
          title={category ? placeCategoryLabel(category) : t('home.categories')}
          backgroundColor={colors.surface}
          rounded
          roundedBottom={10}
        />
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    headerHost: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 2,
    },
    list: {
      flex: 1,
      backgroundColor: colors.background,
    },
    listContent: {
      flexGrow: 1,
      gap: 10,
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      paddingBottom: 24,
      backgroundColor: colors.background,
    },
    skeletons: {
      flex: 1,
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      gap: 10,
      backgroundColor: colors.background,
    },
    empty: {
      paddingHorizontal: 20,
      paddingVertical: 28,
      textAlign: 'center',
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: colors.secondaryText,
    },
  });
}
