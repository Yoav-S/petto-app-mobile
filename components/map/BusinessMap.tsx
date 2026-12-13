import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedValue } from 'react-native-reanimated';
import { Check, MapPin } from 'lucide-react-native';
import type MapViewType from 'react-native-maps';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import MapSearchHeader from '@/components/map/MapSearchHeader';
import MapSheet, { SHEET_HEAD, type SheetSnap } from '@/components/map/MapSheet';
import { BranchPinView, useMarkerTracking } from '@/components/map/MapMarkers';
import { Maps, themedMapProps } from '@/components/map/nativeMap';
import { peekLocation } from '@/components/map/deviceLocation';
import { branchHoursStatus } from '@/services/placeHours';
import {
  getPlace,
  readLastNearbyCoords,
  readPlaceDetail,
  rememberPickedBranch,
  type PlaceLocation,
} from '@/services/places';
import { formatKm, formatLocationCount } from '@/utils/localeFormat';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';
import { branchList, branchPoint, regionAround, regionForPoints, type LatLng } from '@/utils/mapGeo';

function branchHours(branch: PlaceLocation) {
  const services = branch.services ?? [];
  return branchHoursStatus(services.length ? services[0].opening_hours : branch.opening_hours);
}

function BranchMarker({
  point,
  selected,
  onPress,
}: {
  point: LatLng;
  selected: boolean;
  onPress: () => void;
}) {
  const [tracking] = useMarkerTracking(selected);
  if (!Maps) return null;
  return (
    <Maps.Marker
      coordinate={point}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={tracking}
      style={{ width: 52, height: 56 }}
      zIndex={selected ? 10 : 1}
      onPress={onPress}
    >
      <BranchPinView selected={selected} />
    </Maps.Marker>
  );
}

/** Map of one business's branches. Picking a branch also switches the detail screen underneath. */
export default function BusinessMap() {
  const params = useLocalSearchParams<{ businessId: string; locationId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { isDark } = useTheme();
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const mapRef = useRef<MapViewType>(null);
  const [place, setPlace] = useState(() => readPlaceDetail(params.businessId));
  const [selectedId, setSelectedId] = useState(params.locationId || '');
  const [frameHeight, setFrameHeight] = useState(0);
  const [headerBottom, setHeaderBottom] = useState(0);
  const [snap, setSnap] = useState<SheetSnap>('standard');
  const sheetTop = useSharedValue(0);

  const [showUser, setShowUser] = useState(false);
  useEffect(() => {
    void peekLocation().then((result) => setShowUser(result.access === 'granted'));
  }, []);

  useEffect(() => {
    if (place || !params.businessId) return;
    void getPlace(params.businessId, readLastNearbyCoords() ?? undefined).then(setPlace).catch(() => {});
  }, [params.businessId, place]);

  const branches = useMemo(() => branchList(place), [place]);
  const current = branches.find((branch) => branch.id === selectedId) ?? branches[0] ?? null;
  const points = useMemo(
    () => branches.map(branchPoint).filter((point): point is LatLng => point != null),
    [branches],
  );
  const initialRegion = useMemo(() => {
    const focus = current ? branchPoint(current) : null;
    return points.length > 1 ? regionForPoints(points) : focus ? regionAround(focus, 0.02) : null;
    // Only the first frame; later selections move the camera themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points]);

  const select = useCallback((branch: PlaceLocation) => {
    setSelectedId(branch.id);
    const point = branchPoint(branch);
    if (point) {
      mapRef.current?.animateCamera({ center: point }, { duration: 260 });
    }
    if (params.businessId) rememberPickedBranch(params.businessId, branch.id);
  }, [params.businessId]);

  const rowDir = headerRowDirection(isRTL);
  const copyAlign = textAlignStart();

  return (
    <View
      style={styles.screen}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.height);
        setFrameHeight((value) => (value === next ? value : next));
      }}
    >
      {Maps && initialRegion ? (
        <Maps.default
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={initialRegion}
          showsUserLocation={showUser}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          mapPadding={{ top: headerBottom, right: 0, bottom: SHEET_HEAD + insets.bottom, left: 0 }}
          {...themedMapProps(isDark)}
        >
          {branches.map((branch) => {
            const point = branchPoint(branch);
            if (!point) return null;
            return (
              <BranchMarker
                key={branch.id}
                point={point}
                selected={branch.id === current?.id}
                onPress={() => select(branch)}
              />
            );
          })}
        </Maps.default>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallback]}>
          {!Maps ? <Text style={styles.muted}>{t('map.unavailable')}</Text> : null}
        </View>
      )}

      <MapSearchHeader
        top={insets.top}
        title={place?.name ?? ''}
        onBack={() => router.back()}
        onLayoutHeight={(bottom) => setHeaderBottom((value) => (value === bottom ? value : bottom))}
      />

      {headerBottom > 0 ? (
        <MapSheet
          frameHeight={frameHeight}
          topLimit={headerBottom}
          bottomInset={insets.bottom}
          snap={snap}
          onSnapChange={setSnap}
          sheetTop={sheetTop}
          head={<Text style={styles.count}>{formatLocationCount(branches.length)}</Text>}
          data={branches}
          keyExtractor={(branch) => branch.id}
          renderItem={({ item: branch }) => {
            const on = branch.id === current?.id;
            const status = branchHours(branch);
            const address = [branch.address, branch.city].map((part) => part.trim()).filter(Boolean).join(', ');
            return (
              <Pressable
                style={[styles.row, rowDir, on ? styles.rowOn : null]}
                onPress={() => select(branch)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={address}
              >
                <View style={[styles.rowIcon, on ? styles.rowIconOn : null]}>
                  <MapPin size={18} color={on ? colors.button.primaryText : colors.brand} />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={[styles.address, copyAlign]} numberOfLines={2}>
                    {address}
                  </Text>
                  <View style={[styles.metaRow, rowDir]}>
                    {typeof branch.distance_km === 'number' ? (
                      <Text style={styles.meta}>{formatKm(branch.distance_km)}</Text>
                    ) : null}
                    {status ? (
                      <Text style={[styles.meta, { color: status.color }]} numberOfLines={1}>
                        {status.label}
                      </Text>
                    ) : null}
                    {status?.detail ? (
                      <Text style={[styles.meta, styles.metaDetail, copyAlign]} numberOfLines={1}>
                        {status.detail}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {on ? <Check size={20} color={colors.brand} /> : null}
              </Pressable>
            );
          }}
        />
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
    fallback: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
      backgroundColor: c.background,
    },
    muted: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      textAlign: 'center',
    },
    count: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 22,
      color: c.primaryText,
      textAlign: 'center',
    },
    row: {
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    rowOn: {
      borderColor: c.brand,
    },
    rowIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.background,
    },
    rowIconOn: {
      backgroundColor: c.brand,
    },
    rowCopy: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    address: {
      fontFamily: 'Rubik-Medium',
      fontSize: 15,
      lineHeight: 20,
      color: c.primaryText,
    },
    metaRow: {
      alignItems: 'center',
      gap: 8,
    },
    meta: {
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
    metaDetail: {
      flexShrink: 1,
    },
  });
}
