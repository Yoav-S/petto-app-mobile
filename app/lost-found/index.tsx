import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LocateFixed, Maximize2, Minimize2, Plus, SlidersHorizontal } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type MapViewType from 'react-native-maps';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLocale, useT } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import LostFoundCard from '@/components/lost-found/LostFoundCard';
import LostFoundFiltersSheet, {
  DEFAULT_LOST_FOUND_FILTERS,
  type LostFoundFilters,
} from '@/components/lost-found/LostFoundFiltersSheet';
import { Maps, mapProvider, themedMapProps } from '@/components/map/nativeMap';
import { peekLocation, requestLocation } from '@/components/map/deviceLocation';
import { readLastNearbyCoords } from '@/services/places';
import { listLostFound, postedSince, type LostFoundKind, type LostFoundReport } from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { headerRowDirection, ltrLock, stretchTextStart } from '@/utils/rtl';
import { regionAround, regionForPoints, type LatLng } from '@/utils/mapGeo';

const FILTERS: Array<LostFoundKind | 'all'> = ['all', 'lost', 'found'];
const FALLBACK: LatLng = { latitude: 47.0105, longitude: 28.8638 };

type SheetSnap = 'down' | 'standard' | 'up';

export default function LostFoundListScreen() {
  const router = useRouter();
  const colors = useColors();
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const t = useT();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapViewType>(null);
  const [kind, setKind] = useState<LostFoundKind | 'all'>('all');
  const [filters, setFilters] = useState<LostFoundFilters>(DEFAULT_LOST_FOUND_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const [items, setItems] = useState<LostFoundReport[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [user, setUser] = useState<LatLng | null>(readLastNearbyCoords());
  const userRef = useRef(user);
  userRef.current = user;
  const [headerHeight, setHeaderHeight] = useState(insets.top + 88);
  const [frameHeight, setFrameHeight] = useState(812);
  const [snap, setSnap] = useState<SheetSnap>('standard');
  const snapRef = useRef(snap);
  snapRef.current = snap;

  const sheetTops = useMemo(() => {
    const down = Math.max(headerHeight + 80, frameHeight - 72);
    const standard = Math.min(down - 80, Math.max(headerHeight + 120, 400));
    const up = headerHeight + 8;
    return { down, standard, up };
  }, [frameHeight, headerHeight]);

  const [sheetTop, setSheetTop] = useState(sheetTops.standard);
  const sheetTopRef = useRef(sheetTop);
  sheetTopRef.current = sheetTop;

  const applySnap = useCallback(
    (next: SheetSnap) => {
      setSnap(next);
      setSheetTop(sheetTops[next]);
    },
    [sheetTops],
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 6,
        onPanResponderMove: (_, gesture) => {
          const start = sheetTops[snapRef.current];
          const next = Math.min(sheetTops.down, Math.max(sheetTops.up, start + gesture.dy));
          setSheetTop(next);
        },
        onPanResponderRelease: (_, gesture) => {
          const current = sheetTopRef.current;
          if (gesture.vy < -0.4 || current < (sheetTops.standard + sheetTops.up) / 2) {
            applySnap(current < sheetTops.standard - 40 ? 'up' : 'standard');
            return;
          }
          if (gesture.vy > 0.4 || current > (sheetTops.standard + sheetTops.down) / 2) {
            applySnap('down');
            return;
          }
          applySnap('standard');
        },
      }),
    [applySnap, sheetTops],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const peeked = await peekLocation();
      const coords = peeked.coords ?? userRef.current;
      if (peeked.coords) setUser(peeked.coords);
      const page = await listLostFound({
        kind: kind === 'all' ? null : kind,
        petType: filters.petType === 'all' ? null : filters.petType,
        lat: coords?.latitude ?? null,
        lng: coords?.longitude ?? null,
        radiusKm: coords && filters.radiusKm ? filters.radiusKm : null,
        since: postedSince(filters.posted),
        sort: coords && filters.sort === 'nearest' ? 'nearest' : 'newest',
        limit: 200,
      });
      setItems(page.items ?? []);
      setTotal(page.total ?? page.items?.length ?? 0);
    } catch (err) {
      setError(getErrorMessage(err));
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [filters, kind]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const pins = items.filter(
    (item) => item.latitude != null && item.longitude != null,
  );

  const region = useMemo(() => {
    const points = pins.map((item) => ({
      latitude: item.latitude as number,
      longitude: item.longitude as number,
    }));
    return regionForPoints(points, user ?? FALLBACK) ?? regionAround(user ?? FALLBACK);
  }, [pins, user]);

  async function recenter() {
    const next = user ?? (await requestLocation()).coords;
    if (!next) return;
    setUser(next);
    mapRef.current?.animateToRegion(regionAround(next), 280);
  }

  const sheetTitle =
    snap === 'down'
      ? `${total} ${t('lostFound.title')}`
      : t(`lostFound.filter_${kind}`);

  const list = (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={[styles.list, { paddingBottom: 110 + insets.bottom }]}
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator style={styles.loader} color={colors.brand} />
        ) : (
          <Text style={[styles.empty, stretchTextStart()]}>{error || t('lostFound.empty')}</Text>
        )
      }
      renderItem={({ item }) => (
        <LostFoundCard report={item} onPress={() => router.push(`/lost-found/${item.id}` as never)} />
      )}
    />
  );

  return (
    <View
      style={[styles.screen, ltrLock()]}
      onLayout={(event) => setFrameHeight(Math.round(event.nativeEvent.layout.height))}
    >
      {catalog ? null : (
        <Maps.default
          ref={mapRef}
          provider={mapProvider()}
          style={styles.map}
          initialRegion={region}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          {...themedMapProps(isDark)}
        >
          {pins.map((item) => (
            <Maps.Marker
              key={item.id}
              coordinate={{ latitude: item.latitude as number, longitude: item.longitude as number }}
              pinColor={item.kind === 'lost' ? '#EF4444' : '#1EC876'}
              onPress={() => router.push(`/lost-found/${item.id}` as never)}
            />
          ))}
        </Maps.default>
      )}

      <View
        style={styles.headerWrap}
        onLayout={(event) => setHeaderHeight(Math.round(event.nativeEvent.layout.height))}
      >
        <SettingsHeader title={t('lostFound.title')} rounded />
        <View style={[styles.toolbar, headerRowDirection(isRTL)]}>
          <View style={[styles.chips, headerRowDirection(isRTL)]}>
            <Pressable
              style={styles.iconChip}
              onPress={() => setFiltersOpen(true)}
              accessibilityLabel={t('lostFound.filters')}
            >
              <SlidersHorizontal size={16} color={colors.primaryText} />
            </Pressable>
            {FILTERS.map((item) => {
              const active = kind === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setKind(item)}
                  style={[styles.chip, active ? styles.chipActive : null]}
                >
                  <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
                    {t(`lostFound.filter_${item}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            style={styles.expand}
            onPress={() => setCatalog((current) => !current)}
            accessibilityLabel={catalog ? t('lostFound.show_map') : t('lostFound.show_catalog')}
          >
            {catalog ? (
              <Minimize2 size={16} color={colors.primaryText} />
            ) : (
              <Maximize2 size={16} color={colors.primaryText} />
            )}
          </Pressable>
        </View>
      </View>

      {catalog ? (
        <View style={[styles.catalog, { paddingTop: headerHeight + 8 }]}>{list}</View>
      ) : (
        <>
          <Pressable
            style={[
              styles.locate,
              isRTL ? styles.locateRtl : styles.locateLtr,
              { top: Math.max(headerHeight + 12, sheetTop - 48) },
            ]}
            onPress={() => void recenter()}
            accessibilityLabel={t('lostFound.recenter')}
          >
            <LocateFixed size={16} color={colors.primaryText} />
          </Pressable>
          <View style={[styles.sheet, { top: sheetTop }]}>
            <View {...pan.panHandlers} style={styles.handleHit}>
              <View style={styles.handle} />
            </View>
            <Text
              style={[
                snap === 'down' ? styles.countTitle : styles.sheetTitle,
                stretchTextStart(),
                snap === 'down' ? styles.countCenter : null,
              ]}
            >
              {sheetTitle}
            </Text>
            {snap === 'down' ? null : list}
          </View>
        </>
      )}

      <Pressable
        style={[
          styles.fab,
          isRTL ? styles.fabRtl : styles.fabLtr,
          { bottom: 22 + insets.bottom },
        ]}
        onPress={() => router.push('/lost-found/create' as never)}
        accessibilityRole="button"
        accessibilityLabel={t('lostFound.create')}
      >
        <Plus size={24} color="#FFFFFF" />
      </Pressable>

      <LostFoundFiltersSheet
        visible={filtersOpen}
        value={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={setFilters}
      />
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    map: { ...StyleSheet.absoluteFillObject },
    headerWrap: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 4,
    },
    toolbar: {
      marginTop: 8,
      paddingHorizontal: 20,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    chips: { alignItems: 'center', gap: 8, flexShrink: 1 },
    iconChip: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: c.panel,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chip: {
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: c.panel,
    },
    chipActive: { backgroundColor: c.brand },
    chipText: {
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
    },
    chipTextActive: { color: '#F6F7F9', fontFamily: 'Rubik-Medium' },
    expand: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catalog: { flex: 1, paddingHorizontal: 20 },
    locate: {
      position: 'absolute',
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 3,
    },
    locateLtr: { right: 20 },
    locateRtl: { left: 20 },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: c.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      zIndex: 2,
    },
    handleHit: { height: 28, alignItems: 'center', justifyContent: 'center' },
    handle: {
      width: 36,
      height: 5,
      borderRadius: 100,
      backgroundColor: c.border,
    },
    sheetTitle: {
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 24,
      lineHeight: 28,
      marginBottom: 16,
    },
    countTitle: {
      color: c.primaryText,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
    },
    countCenter: { textAlign: 'center' },
    list: { gap: 16, paddingBottom: 24 },
    loader: { marginTop: 24 },
    empty: {
      color: c.secondaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 15,
      marginTop: 24,
    },
    fab: {
      position: 'absolute',
      width: 56,
      height: 56,
      borderRadius: 16,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 5,
    },
    fabLtr: { right: 20 },
    fabRtl: { left: 20 },
  });
