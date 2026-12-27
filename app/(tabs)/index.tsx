import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Platform,
  AppState,
  PermissionsAndroid,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CalendarClock, Plus, User } from 'lucide-react-native';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { t } from '@/i18n';
import { usePetsQuery } from '@/hooks/useCachedQueries';
import { useActivePet } from '@/store/petStore';
import { guardAddPet, guardSelectPet } from '@/services/subscription';
import {
  clearNearbyCache,
  listCategoryCounts,
  listPlaces,
  placeKey,
  rememberNearby,
  rememberNearbyCoords,
  rememberNearYouOpen,
  readNearYouOpen,
  type BusinessPlace,
} from '@/services/places';
import { playPetSound, warmupPetSounds } from '@/services/petSound';
import { petPhotoSource } from '@/utils/petPhotoSource';
import NearYouSheet from '@/components/home/NearYouSheet';
import CategoryTile, { CATEGORY_TILE } from '@/components/home/CategoryTile';
import FitLabel from '@/components/ui/FitLabel';
import HeaderIconButton from '@/components/ui/HeaderIconButton';
import { placeCategoryLabel } from '@/utils/placeCategoryLabel';
import { CATEGORY_ART, CATEGORY_EMOJI } from '@/components/business/categoryArt';
import type { BusinessCategory } from '@/services/places';
import type { Pet } from '@/types/api';
import { useLocale } from '@/context/LocaleContext';
import { chevronForwardIcon, headerRowDirection } from '@/utils/rtl';

/** Greeting switches at these local hours. */
const MORNING_HOUR = 5;
const AFTERNOON_HOUR = 12;
const EVENING_HOUR = 17;
const NIGHT_HOUR = 21;

/** Header profile photo. The greeting row around it is taller than the photo. */
const GREETING_AVATAR = 42;
const PET_SIZE = 72;
const PET_GAP = 16;
const CATEGORY_INSET = 20;

/** Snap points that keep the peek, plus a final stop that shows the last item whole. */
function peekSnapOffsets(
  viewport: number,
  item: number,
  gap: number,
  count: number,
  inset = 0,
  trailing = 0,
): number[] | undefined {
  if (viewport <= 0 || count <= 1) return undefined;
  const stride = item + gap;
  const content = inset + count * item + Math.max(0, count - 1) * gap + trailing;
  const max = Math.max(0, Math.round(content - viewport));
  if (max <= 1) return undefined;
  const offsets = [0];
  for (let index = 1; index < count; index += 1) {
    const offset = index * stride;
    if (offset >= max - 1) break;
    offsets.push(offset);
  }
  if (offsets[offsets.length - 1] !== max) offsets.push(max);
  return offsets;
}

type HomeCoords = { latitude: number; longitude: number };

/** Survives leaving home for a pet and coming back. Cleared when location is off. */
let savedNearby: {
  coords: HomeCoords;
  places: BusinessPlace[];
  hasMore: boolean;
} | null = null;

function sameSpot(a: HomeCoords, b: HomeCoords): boolean {
  return Math.abs(a.latitude - b.latitude) < 0.0002
    && Math.abs(a.longitude - b.longitude) < 0.0002;
}

function mergeFirstPage(current: BusinessPlace[], fresh: BusinessPlace[]): BusinessPlace[] {
  if (current.length === 0) return fresh;
  const freshIds = new Set(fresh.map(placeKey));
  const rest = current.filter((item) => !freshIds.has(placeKey(item)));
  return [...fresh, ...rest];
}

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

type LocationModule = typeof import('expo-location');

function locationModule(): LocationModule | null {
  try {
    requireOptionalNativeModule('ExpoLocation');
    return require('expo-location') as LocationModule;
  } catch {
    return null;
  }
}

function permissionGranted(permission: {
  granted?: boolean;
  status?: string;
  android?: { accuracy?: string };
}): boolean {
  if (permission.granted || permission.status === 'granted') return true;
  const accuracy = permission.android?.accuracy;
  return accuracy === 'fine' || accuracy === 'coarse';
}

async function androidLocationGranted(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    const coarse = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
    return fine || coarse;
  } catch {
    return false;
  }
}

const LOCATION_GRANTED_KEY = 'ragly.locationGranted';
let rememberedLocationGranted = false;

async function readRememberedGrant(): Promise<boolean> {
  if (rememberedLocationGranted) return true;
  try {
    rememberedLocationGranted = (await AsyncStorage.getItem(LOCATION_GRANTED_KEY)) === '1';
  } catch {
    rememberedLocationGranted = false;
  }
  return rememberedLocationGranted;
}

function writeRememberedGrant(on: boolean): void {
  rememberedLocationGranted = on;
  void AsyncStorage.setItem(LOCATION_GRANTED_KEY, on ? '1' : '0').catch(() => {});
}

function permissionDenied(permission: { granted?: boolean; status?: string }): boolean {
  return permission.status === 'denied' && !permission.granted;
}

function greetingKey(now = new Date()): string {
  const hour = now.getHours();
  if (hour >= NIGHT_HOUR || hour < MORNING_HOUR) return 'home.greeting_night';
  if (hour >= EVENING_HOUR) return 'home.greeting_evening';
  if (hour >= AFTERNOON_HOUR) return 'home.greeting_afternoon';
  return 'home.greeting_morning';
}

export default function DiscoverHomeScreen() {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const { isDark } = useTheme();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { accountName, accountPhotoUrl } = useAuth();
  const { setActivePetId } = useActivePet();
  const petsQuery = usePetsQuery();
  const pets = petsQuery.data ?? [];

  const [coords, setCoords] = useState<HomeCoords | null>(() => {
    if (savedNearby) {
      rememberNearby(savedNearby.coords, null, savedNearby.places, savedNearby.hasMore);
    }
    return savedNearby?.coords ?? null;
  });
  const [places, setPlaces] = useState<BusinessPlace[]>(savedNearby?.places ?? []);
  const [placesLoading, setPlacesLoading] = useState(!(savedNearby?.places.length));
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(savedNearby?.hasMore ?? false);
  const [placesEpoch, setPlacesEpoch] = useState(0);
  const [frameWidth, setFrameWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(0);
  const [aboveHeight, setAboveHeight] = useState(0);
  const [nearOpen, setNearOpen] = useState(false);
  const [restoreNearOpen, setRestoreNearOpen] = useState(false);
  const [petsTrack, setPetsTrack] = useState(0);
  const [categoryTrack, setCategoryTrack] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number> | null>(null);
  const [categoryCountsLoading, setCategoryCountsLoading] = useState(true);

  useEffect(() => {
    warmupPetSounds();
  }, []);

  const [locating, setLocating] = useState(false);
  /** null while the permission check is still running. */
  const [locationOn, setLocationOn] = useState<boolean | null>(savedNearby ? true : null);
  const locatingRef = useRef(false);
  const locationAskRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const hasMoreRef = useRef(savedNearby?.hasMore ?? false);
  const placesRef = useRef<BusinessPlace[]>(savedNearby?.places ?? []);
  const coordsRef = useRef(coords);
  hasMoreRef.current = hasMore;
  placesRef.current = places;
  coordsRef.current = coords;

  useEffect(() => {
    // Wait until location is known so the first count already uses the same
    // country filter as nearby businesses.
    if (locationOn === null) return;
    if (locationOn && coords == null) return;
    let cancelled = false;
    setCategoryCountsLoading(true);
    void listCategoryCounts(locationOn ? coords : null)
      .then((counts) => {
        if (!cancelled) setCategoryCounts(counts);
      })
      .catch(() => {
        if (!cancelled) setCategoryCounts(null);
      })
      .finally(() => {
        if (!cancelled) setCategoryCountsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [coords, locationOn]);

  const publishCoords = useCallback((next: HomeCoords) => {
    coordsRef.current = next;
    rememberNearbyCoords(next);
    setCoords((current) => (current && sameSpot(current, next) ? current : next));
    if (placesRef.current.length === 0) setPlacesLoading(true);
  }, []);

  const clearNearby = useCallback(() => {
    savedNearby = null;
    clearNearbyCache();
    placesRef.current = [];
    hasMoreRef.current = false;
    setCoords(null);
    setPlaces([]);
    setHasMore(false);
    setPlacesLoading(false);
  }, []);

  const readPosition = useCallback(async (location: LocationModule) => {
    const last = await location.getLastKnownPositionAsync();
    if (last) {
      publishCoords({
        latitude: last.coords.latitude,
        longitude: last.coords.longitude,
      });
    }
    try {
      const position = await location.getCurrentPositionAsync({
        accuracy: location.Accuracy.Balanced,
      });
      publishCoords({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch {
      // Permission is still on. Keep the list that is already on screen.
    }
  }, [publishCoords]);

  /** Load businesses only when location is already allowed. Never opens a dialog. */
  const refreshGrantedLocation = useCallback(async () => {
    const remembered = await readRememberedGrant();
    const location = locationModule();
    let androidGranted = await androidLocationGranted();
    if (remembered || androidGranted) setLocationOn(true);
    if (!location) {
      console.log('[location] launch', { module: false, androidGranted, remembered });
      if (androidGranted || remembered) {
        setLocationOn(true);
        setPlacesLoading(false);
        return;
      }
      setLocationOn(false);
      setPlacesLoading(false);
      return;
    }
    if (!placesRef.current.length) setPlacesLoading(true);
    let permission = await location.getForegroundPermissionsAsync();
    let granted = permissionGranted(permission) || androidGranted;
    console.log('[location] launch', {
      status: permission.status,
      grantedFlag: permission.granted,
      accuracy: permission.android?.accuracy,
      androidGranted,
      remembered,
      module: true,
    });
    if (!granted) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      permission = await location.getForegroundPermissionsAsync();
      androidGranted = androidGranted || (await androidLocationGranted());
      granted = permissionGranted(permission) || androidGranted;
    }
    // getForegroundPermissionsAsync can stay "denied" after location was already allowed.
    // requestForegroundPermissionsAsync returns the live grant and does not prompt in that case.
    if (!granted && permission.status === 'denied' && !locationAskRef.current) {
      locationAskRef.current = true;
      permission = await location.requestForegroundPermissionsAsync();
      androidGranted = androidGranted || (await androidLocationGranted());
      granted = permissionGranted(permission) || androidGranted;
      console.log('[location] recheck', {
        status: permission.status,
        grantedFlag: permission.granted,
        accuracy: permission.android?.accuracy,
        androidGranted,
      });
    }
    if (!granted) {
      try {
        const last = await location.getLastKnownPositionAsync();
        if (last) {
          granted = true;
          publishCoords({
            latitude: last.coords.latitude,
            longitude: last.coords.longitude,
          });
        }
      } catch {
        // A missing cached fix is not proof that permission is off.
      }
    }
    if (!granted) {
      try {
        const position = await location.getCurrentPositionAsync({
          accuracy: location.Accuracy.Lowest,
        });
        granted = true;
        publishCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      } catch {
        // Reading a fix failed. Fall through to the permission result.
      }
    }
    if (granted || remembered) {
      if (granted) writeRememberedGrant(true);
      setLocationOn(true);
      await readPosition(location);
      if (!coordsRef.current) setPlacesLoading(false);
      return;
    }
    if (permissionDenied(permission) && !(await androidLocationGranted())) {
      writeRememberedGrant(false);
      setLocationOn(false);
      clearNearby();
      return;
    }
    setLocationOn(false);
    clearNearby();
  }, [clearNearby, publishCoords, readPosition]);

  useFocusEffect(
    useCallback(() => {
      setRestoreNearOpen(readNearYouOpen());
      void petsQuery.refetch();
      if (locatingRef.current) return;
      const before = coordsRef.current;
      void refreshGrantedLocation()
        .catch(() => {
          // Keep the nearby list if location was already allowed. A failed
          // refresh is not the same as location being turned off.
        })
        .finally(() => {
          const after = coordsRef.current;
          if (after && before && sameSpot(before, after) && placesRef.current.length) {
            setPlacesEpoch((value) => value + 1);
          }
        });
    }, [petsQuery.refetch, refreshGrantedLocation, clearNearby]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || locatingRef.current) return;
      void refreshGrantedLocation().catch(() => {
        // Same as focus: do not treat a transient location error as permission off.
      });
    });
    return () => subscription.remove();
  }, [refreshGrantedLocation, clearNearby]);

  useEffect(() => {
    if (!coords) return;
    let cancelled = false;
    const refreshing = placesRef.current.length > 0;
    if (!refreshing) setPlacesLoading(true);
    listPlaces({
      latitude: coords.latitude,
      longitude: coords.longitude,
      offset: 0,
    })
      .then((page) => {
        if (cancelled) return;
        const merged = mergeFirstPage(placesRef.current, page.items);
        const more = merged.length > page.items.length ? hasMoreRef.current : page.has_more;
        placesRef.current = merged;
        hasMoreRef.current = more;
        savedNearby = { coords, places: merged, hasMore: more };
        rememberNearby(coords, null, merged, more);
        setPlaces(merged);
        setHasMore(more);
      })
      .catch(() => {
        if (!cancelled && placesRef.current.length === 0) setPlaces([]);
      })
      .finally(() => {
        if (!cancelled) setPlacesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [coords, placesEpoch]);

  const loadMore = useCallback(async () => {
    const here = coordsRef.current;
    if (!here || !hasMoreRef.current || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const page = await listPlaces({
        latitude: here.latitude,
        longitude: here.longitude,
        offset: placesRef.current.length,
      });
      const seen = new Set(placesRef.current.map(placeKey));
      const extra = page.items.filter((item) => !seen.has(placeKey(item)));
      if (extra.length === 0) {
        hasMoreRef.current = false;
        setHasMore(false);
      return;
    }
      placesRef.current = [...placesRef.current, ...extra];
      hasMoreRef.current = page.has_more;
      if (here) {
        savedNearby = {
          coords: here,
          places: placesRef.current,
          hasMore: page.has_more,
        };
        rememberNearby(here, null, placesRef.current, page.has_more);
      }
      setPlaces(placesRef.current);
      setHasMore(page.has_more);
    } catch {
      setHasMore(false);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  async function enableLocation() {
    if (locatingRef.current) return;
    const location = locationModule();
    locatingRef.current = true;
    setLocating(true);
    try {
      if (await androidLocationGranted()) {
        writeRememberedGrant(true);
        setLocationOn(true);
        if (location) {
          if (!placesRef.current.length) setPlacesLoading(true);
          await readPosition(location);
          if (!coordsRef.current) setPlacesLoading(false);
        }
        return;
      }
      if (!location) return;
      let permission = await location.getForegroundPermissionsAsync();
      if (!permissionGranted(permission)) {
        permission = await location.requestForegroundPermissionsAsync();
      }
      if (!permissionGranted(permission) && !(await androidLocationGranted())) {
        setLocationOn(false);
        if (!permission.canAskAgain) {
          await Linking.openSettings();
        }
        return;
      }
      writeRememberedGrant(true);
      setLocationOn(true);
      if (!placesRef.current.length) setPlacesLoading(true);
      await readPosition(location);
      if (!coordsRef.current) setPlacesLoading(false);
    } catch {
      if (!placesRef.current.length) clearNearby();
    } finally {
      locatingRef.current = false;
      setLocating(false);
    }
  }

  async function openPet(pet: Pet) {
    if (!(await guardSelectPet(router, pet))) return;
    playPetSound(pet.type);
    await setActivePetId(pet.id);
    router.push('/pet-home' as never);
  }

  async function addPet() {
    if (!(await guardAddPet(router, pets.length))) return;
    router.push('/pets/add' as never);
  }

  function openPlace(place: BusinessPlace) {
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
        lat: coordsRef.current ? String(coordsRef.current.latitude) : '',
        lng: coordsRef.current ? String(coordsRef.current.longitude) : '',
        origin: 'near',
      },
    } as never);
  }

  const greeting = (
    <View
      style={[styles.greetingBar, { paddingTop: insets.top + 10, paddingBottom: 8 }]}
      pointerEvents={nearOpen ? 'none' : 'auto'}
    >
      {/* Explicit LTR + row-reverse — root direction alone is unreliable on iOS. */}
      <View style={[styles.welcomeRow, headerRowDirection(isRTL)]}>
        <View style={[styles.greeting, headerRowDirection(isRTL)]}>
          <TouchableOpacity
            style={styles.avatar}
            disabled={nearOpen}
            onPress={() => router.push('/settings/account' as never)}
            accessibilityRole="button"
            accessibilityLabel={t('settings.my_profile')}
          >
            {accountPhotoUrl ? (
              <Image
                source={{ uri: accountPhotoUrl }}
                style={styles.avatarImage}
                contentFit="cover"
              />
            ) : (
              <View style={styles.avatarFallback}>
                <User size={24} color={colors.primaryText} />
              </View>
            )}
          </TouchableOpacity>
          <View style={styles.greetingCopy}>
            <Text style={[styles.greetingLine, isRTL ? styles.greetingCopyRtl : null]}>
              {t(greetingKey())}
            </Text>
            {accountName ? (
              <Text
                style={[styles.nameLine, isRTL ? styles.greetingCopyRtl : null]}
                numberOfLines={1}
              >
                {`${accountName} !`}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={[styles.headerActions, headerRowDirection(isRTL)]}>
          <HeaderIconButton
            disabled={nearOpen}
            accessibilityLabel={t('lostFound.title')}
            style={styles.settingsButton}
            onPress={() => router.push('/lost-found' as never)}
          >
            <CalendarClock size={24} color={colors.primaryText} />
          </HeaderIconButton>
        </View>
      </View>
    </View>
  );

  const petViewport = petsTrack || frameWidth;
  const categoryViewport = categoryTrack || frameWidth;
  const petSnaps = peekSnapOffsets(
    petViewport,
    PET_SIZE,
    PET_GAP,
    1 + pets.length,
    CATEGORY_INSET,
    CATEGORY_INSET,
  );
  const categorySnaps = peekSnapOffsets(
    categoryViewport,
    CATEGORY_TILE.width,
    CATEGORY_TILE.gap,
    CATEGORIES.length,
    CATEGORY_INSET,
    CATEGORY_INSET,
  );

  const homeHeader = (
    <View style={styles.scrollStack}>
      <View style={styles.welcomeCard}>
        <View style={styles.petsBlock}>
          <Text
            style={[
              styles.sectionTitle,
              styles.petTitle,
              isRTL ? styles.sectionTitleRtl : null,
            ]}
          >
            {t('home.my_pets')}
          </Text>
          <View
            style={[styles.rowTrack, isRTL ? styles.rowTrackRtl : styles.rowTrackLtr]}
            onLayout={(event) => {
              const next = Math.round(event.nativeEvent.layout.width);
              setPetsTrack((current) => (current === next ? current : next));
            }}
          >
          <ScrollView
            key={isRTL ? 'pets-rtl' : 'pets-ltr'}
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToOffsets={petSnaps}
            disableIntervalMomentum
            style={styles.rowScroll}
            contentContainerStyle={styles.petScrollContent}
          >
            <TouchableOpacity
              style={styles.petItem}
              onPress={() => void addPet()}
            >
              <View
                style={[
                  styles.addPhoto,
                  isDark ? { backgroundColor: colors.iconChip } : null,
                ]}
              >
                <Plus size={24} color={colors.primaryText} />
              </View>
              <FitLabel maxWidth={PET_SIZE} style={styles.petName}>
                {t('home.add')}
              </FitLabel>
            </TouchableOpacity>
            {pets.map((pet) => (
              <TouchableOpacity
                key={pet.id}
                style={styles.petItem}
                onPress={() => void openPet(pet)}
              >
                <Image
                  source={petPhotoSource(pet)}
                  style={styles.petPhoto}
                  contentFit="cover"
                />
                <FitLabel maxWidth={PET_SIZE} style={styles.petName}>
                  {pet.name}
                </FitLabel>
              </TouchableOpacity>
            ))}
          </ScrollView>
          </View>
        </View>
      </View>

      <View style={styles.categoriesCard}>
        <View style={[styles.categoryHeader, headerRowDirection(isRTL)]}>
          <Text
            style={[
              styles.sectionTitle,
              styles.categoryTitle,
              isRTL ? styles.sectionTitleRtl : null,
            ]}
          >
            {t('home.categories')}
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/business/categories' as never)}
            accessibilityRole="button"
            accessibilityLabel={t('home.see_all')}
            style={[styles.seeAll, headerRowDirection(isRTL)]}
          >
            <Text style={[styles.seeAllText, isRTL ? styles.sectionTitleRtl : null]} numberOfLines={1}>{t('home.see_all')}</Text>
            <Ionicons name={chevronForwardIcon()} size={16} color={colors.primaryText} />
          </TouchableOpacity>
        </View>
        <View
          style={[styles.rowTrack, isRTL ? styles.rowTrackRtl : styles.rowTrackLtr]}
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.width);
            setCategoryTrack((current) => (current === next ? current : next));
          }}
        >
        <ScrollView
          key={isRTL ? 'categories-rtl' : 'categories-ltr'}
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToOffsets={categorySnaps}
          disableIntervalMomentum
          style={styles.rowScroll}
          contentContainerStyle={styles.categoryScroll}
        >
          {CATEGORIES.map((category) => (
            <CategoryTile
              key={category}
              label={placeCategoryLabel(category)}
              art={CATEGORY_ART[category]}
              emoji={CATEGORY_EMOJI[category]}
              count={
                !categoryCountsLoading && typeof categoryCounts?.[category] === 'number'
                  ? categoryCounts[category]
                  : null
              }
              countLoading={categoryCountsLoading}
              backgroundColor={isDark ? colors.iconChip : undefined}
              onPress={() =>
                router.push({
                  pathname: '/business/category/[category]',
                  params: { category },
                } as never)
              }
            />
          ))}
        </ScrollView>
        </View>
      </View>
    </View>
  );

  return (
    <View
      style={styles.screen}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width >= 280 && Math.round(width) !== frameWidth) setFrameWidth(Math.round(width));
        if (height && Math.round(height) !== frameHeight) setFrameHeight(Math.round(height));
      }}
    >
      <View
        style={[
          styles.homeScroll,
          frameWidth ? { width: frameWidth } : null,
        ]}
      >
        {locationOn !== false ? (
          <>
            <View
              style={{ width: frameWidth || '100%' }}
              onLayout={(event) => {
                const next = Math.round(event.nativeEvent.layout.height);
                setAboveHeight((current) => (current === next ? current : next));
              }}
            >
              {greeting}
              <View style={styles.scrollStack}>{homeHeader}</View>
            </View>
            <NearYouSheet
              anchorTop={aboveHeight > 0 ? aboveHeight + 4 : 0}
              topInset={insets.top}
              frameWidth={frameWidth}
              restoreOpen={restoreNearOpen}
              onExpandedChange={(open) => {
                setNearOpen(open);
                rememberNearYouOpen(open);
                // Clear restore after an explicit close (X or device back) so a
                // layout pass cannot re-expand a sheet the user already shut.
                if (!open) setRestoreNearOpen(false);
              }}
              frameHeight={frameHeight}
              places={places}
              loading={placesLoading || coords == null}
              loadingMore={loadingMore}
              bottomInset={insets.bottom}
              onLoadMore={() => void loadMore()}
              onPressPlace={openPlace}
              onPressMap={() => router.push('/map' as never)}
            />
          </>
        ) : (
          <ScrollView
            style={styles.placeList}
            contentContainerStyle={[
              styles.locationScroll,
              { width: frameWidth || '100%' },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {greeting}
            <View style={styles.scrollStack}>{homeHeader}</View>
            <View style={[styles.locationCard, { paddingBottom: insets.bottom + 22 }]}>
              <View style={styles.locationHandle} />
              <View style={styles.locationBody}>
                <View style={styles.locationCopy}>
                  <Text style={styles.locationTitle}>{t('home.near_title')}</Text>
                  <Text style={styles.locationSubtitle}>{t('home.near_subtitle')}</Text>
                </View>
                <TouchableOpacity
                  style={styles.locationButton}
                  onPress={() => void enableLocation()}
                  disabled={locating}
                >
                  <Text style={styles.locationButtonText}>{t('home.enable_location')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );
}
function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
      overflow: 'visible',
    },
    greetingBar: {
      width: '100%',
      backgroundColor: colors.surface,
      paddingHorizontal: 20,
    },
    homeScroll: {
      flex: 1,
      width: '100%',
    },
    scrollStack: {
      width: '100%',
      gap: 4,
    },
    welcomeCard: {
      width: '100%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      paddingTop: 4,
      paddingBottom: 22,
      gap: 22,
      flexShrink: 0,
    },
    welcomeRow: {
      height: 46,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    greeting: {
      flex: 1,
      minWidth: 0,
      alignItems: 'center',
      gap: 12,
    },
    greetingCopy: {
      flexShrink: 1,
      minWidth: 0,
      gap: 2,
    },
    greetingCopyRtl: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    avatar: {
      width: GREETING_AVATAR,
      height: GREETING_AVATAR,
      borderRadius: 12,
      overflow: 'hidden',
      flexShrink: 0,
      backgroundColor: colors.background,
    },
    avatarImage: {
      width: GREETING_AVATAR,
      height: GREETING_AVATAR,
    },
    avatarFallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    greetingLine: {
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      color: colors.primaryText,
    },
    nameLine: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: colors.primaryText,
    },
    settingsButton: {
      flexShrink: 0,
    },
    petsBlock: {
      width: '100%',
      gap: 16,
    },
    sectionTitle: {
      // Isolate from root `direction: rtl` so physical textAlign works
      // (same pattern as ScreenHeader / HeaderTitle).
      direction: 'ltr',
      alignSelf: 'stretch',
      width: '100%',
      fontFamily: 'Rubik-Regular',
      fontSize: 24,
      lineHeight: 28,
      color: colors.primaryText,
      textAlign: 'left',
      writingDirection: 'ltr',
    },
    sectionTitleRtl: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    rowTrack: {
      width: '100%',
    },
    rowTrackLtr: {
      direction: 'ltr',
    },
    rowTrackRtl: {
      direction: 'rtl',
    },
    rowScroll: {
      width: '100%',
      flexGrow: 0,
    },
    petTitle: {
      marginLeft: 20,
      marginRight: 20,
    },
    petScrollContent: {
      paddingLeft: 20,
      paddingRight: 20,
      gap: PET_GAP,
    },
    petItem: {
      width: PET_SIZE,
      gap: 8,
      alignItems: 'center',
    },
    petPhoto: {
      width: PET_SIZE,
      height: PET_SIZE,
      borderRadius: 22,
      backgroundColor: colors.background,
    },
    addPhoto: {
      width: PET_SIZE,
      height: PET_SIZE,
      borderRadius: 22,
      padding: 24,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    petName: {
      height: 20,
      textAlign: 'center',
      color: colors.primaryText,
    },
    categoriesCard: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      gap: 16,
      flexShrink: 0,
    },
    categoryHeader: {
      width: '100%',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
    },
    categoryTitle: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
      width: 'auto',
      alignSelf: 'center',
      marginLeft: 0,
      marginRight: 0,
    },
    seeAll: {
      flexShrink: 0,
      alignItems: 'center',
      gap: 2,
    },
    seeAllText: {
      fontFamily: 'Rubik-Medium',
      fontWeight: '500',
      fontSize: 14,
      lineHeight: 18,
      letterSpacing: 0,
      color: colors.primaryText,
    },
    headerActions: {
      alignItems: 'center',
      gap: 8,
    },
    categoryScroll: {
      paddingLeft: 20,
      paddingRight: 20,
      gap: CATEGORY_TILE.gap,
      alignItems: 'flex-start',
      flexGrow: 0,
    },
    nearSheet: {
      marginTop: 4,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    curtain: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 8,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: 'hidden',
    },
    curtainList: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    nearHandleHit: {
      alignItems: 'center',
      paddingTop: 8,
      paddingBottom: 12,
    },
    nearHandle: {
      width: 36,
      height: 5,
      borderRadius: 100,
      backgroundColor: colors.border,
    },
    nearBody: {
      backgroundColor: colors.surface,
      paddingBottom: 10,
    },
    skeletonStack: {
      backgroundColor: colors.surface,
      gap: 10,
      paddingBottom: 10,
    },
    nearFooter: {
      flexGrow: 1,
      backgroundColor: colors.surface,
    },
    nearHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 20,
      paddingTop: 0,
      marginBottom: 10,
    },
    nearTitle: {
      flex: 1,
    },
    nearEmptyWrap: {
      flexGrow: 1,
      flex: 1,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
      paddingVertical: 28,
    },
    nearEmpty: {
      textAlign: 'center',
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: colors.secondaryText,
    },
    placeList: {
      flex: 1,
      width: '100%',
      alignSelf: 'stretch',
      backgroundColor: colors.background,
    },
    placeListContent: {
      width: '100%',
      alignSelf: 'stretch',
    },
    locationScroll: {
      flexGrow: 1,
    },
    locationCard: {
      flex: 1,
      width: '100%',
      marginTop: 4,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      alignItems: 'center',
    },
    locationHandle: {
      position: 'absolute',
      top: 8,
      left: '50%',
      marginLeft: -18,
      width: 36,
      height: 5,
      borderRadius: 100,
      backgroundColor: colors.border,
    },
    locationBody: {
      marginTop: 45,
      gap: 20,
      alignItems: 'center',
      paddingHorizontal: 20,
    },
    locationCopy: {
      width: 256,
      gap: 8,
      alignItems: 'center',
    },
    locationTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      textAlign: 'center',
      color: colors.primaryText,
    },
    locationSubtitle: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      textAlign: 'center',
      color: colors.secondaryText,
    },
    locationButton: {
      minWidth: 136,
      height: 48,
      borderRadius: 12,
      backgroundColor: colors.brand,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    locationButtonText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: '#F6F7F9',
      textAlign: 'center',
    },
  });
}
