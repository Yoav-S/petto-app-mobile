import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type MapViewType from 'react-native-maps';
import { type ThemeColors } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import HeaderTitle, { TITLE_FROM_ARROW } from '@/components/ui/HeaderTitle';
import { chevronBackIcon, headerRowDirection } from '@/utils/rtl';
import MapPlacePreview from '@/components/map/MapPlacePreview';
import MapPlacePreviewCard from '@/components/map/MapPlacePreviewCard';
import { BRANCH_PIN_IMAGE, BRANCH_PIN_SELECTED_IMAGE, useUserLocationImage } from '@/components/map/MapMarkers';
import { branchAsPlace } from '@/components/map/branchPreview';
import { markerZoomScale } from '@/components/map/placeMarkerImage';
import { Maps, mapProvider, themedMapProps } from '@/components/map/nativeMap';
import { watchUserLocation } from '@/components/map/deviceLocation';
import {
  getPlace,
  readLastNearbyCoords,
  readPlaceDetail,
  rememberPickedBranch,
  type PlaceLocation,
} from '@/services/places';
import { branchList, branchPoint, regionAround, regionForPoints, type LatLng, type MapRegion } from '@/utils/mapGeo';
import { isServiceArea } from '@/utils/locationModel';

const TEL_AVIV = { latitude: 32.0853, longitude: 34.7818 };

function BranchMarker({
  id,
  point,
  selected,
  onPress,
}: {
  id: string;
  point: LatLng;
  selected: boolean;
  onPress: () => void;
}) {
  if (!Maps) return null;
  const size = selected ? 56 : 24;
  return (
    <Maps.Marker
      identifier={id}
      coordinate={point}
      anchor={{ x: 0.5, y: 0.5 }}
      image={selected ? BRANCH_PIN_SELECTED_IMAGE : BRANCH_PIN_IMAGE}
      tracksViewChanges={false}
      style={{ width: size, height: size }}
      zIndex={selected ? 10 : 1}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
    />
  );
}

/** Full-screen map of one business's branches. No branch list sheet. */
export default function BusinessMap() {
  const params = useLocalSearchParams<{ businessId: string; locationId?: string; preview?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isRTL } = useLocale();
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const rowDir = headerRowDirection(isRTL);
  const mapRef = useRef<MapViewType>(null);
  const framedRef = useRef(false);
  const mapReadyRef = useRef(false);
  const [place, setPlace] = useState(() => readPlaceDetail(params.businessId));
  const [selectedId, setSelectedId] = useState(params.locationId || '');
  const [previewOpen, setPreviewOpen] = useState(params.preview === '1');
  const [headerBottom, setHeaderBottom] = useState(0);
  const [user, setUser] = useState<LatLng | null>(null);
  const [region, setRegion] = useState<MapRegion | null>(null);
  const userLocationImage = useUserLocationImage(markerZoomScale(region?.latitudeDelta));

  useEffect(() => {
    let active = true;
    let stopWatch: (() => void) | undefined;
    void watchUserLocation((here) => {
      if (active) setUser(here);
    }).then((stop) => {
      if (!active) stop();
      else stopWatch = stop;
    });
    return () => {
      active = false;
      stopWatch?.();
    };
  }, []);

  useEffect(() => {
    if (place || !params.businessId) return;
    void getPlace(params.businessId, readLastNearbyCoords() ?? undefined).then(setPlace).catch(() => {});
  }, [params.businessId, place]);

  // Service-area businesses have no branch map — leave this screen.
  useEffect(() => {
    if (place && isServiceArea(place)) {
      router.back();
    }
  }, [place, router]);

  const branches = useMemo(
    () => (place && isServiceArea(place) ? [] : branchList(place)),
    [place],
  );
  const current = useMemo(() => {
    if (!previewOpen) return null;
    return branches.find((branch) => branch.id === selectedId) ?? null;
  }, [branches, previewOpen, selectedId]);
  const points = useMemo(
    () => branches.map(branchPoint).filter((point): point is LatLng => point != null),
    [branches],
  );

  const focusId = params.locationId || '';
  const branchRegion = useMemo(() => {
    if (params.preview === '1' && focusId) {
      const focus = branches.find((branch) => branch.id === focusId);
      const point = focus ? branchPoint(focus) : null;
      if (point) return regionAround(point, 0.015);
    }
    return regionForPoints(points);
  }, [branches, focusId, params.preview, points]);

  const frameBranches = useCallback(() => {
    if (framedRef.current || !mapReadyRef.current || !points.length) return;
    framedRef.current = true;
    const edgePadding = {
      top: Math.max(headerBottom, 72) + 28,
      right: 44,
      bottom: (previewOpen ? 180 : 40) + Math.max(insets.bottom, 12),
      left: 44,
    };
    if (params.preview === '1' && focusId) {
      const focus = branches.find((branch) => branch.id === focusId);
      const point = focus ? branchPoint(focus) : null;
      if (point) {
        mapRef.current?.animateToRegion(regionAround(point, 0.015), 0);
        return;
      }
    }
    if (points.length === 1) {
      mapRef.current?.animateToRegion(regionAround(points[0], 0.015), 0);
      return;
    }
    mapRef.current?.fitToCoordinates(points, { edgePadding, animated: false });
  }, [branches, focusId, headerBottom, insets.bottom, params.preview, points, previewOpen]);

  useEffect(() => {
    frameBranches();
  }, [frameBranches]);

  const previewPlace = useMemo(
    () => (place && current ? branchAsPlace(place, current) : null),
    [current, place],
  );

  const select = useCallback((branch: PlaceLocation) => {
    setSelectedId(branch.id);
    setPreviewOpen(true);
    const point = branchPoint(branch);
    if (point) {
      mapRef.current?.animateToRegion(regionAround(point, 0.015), 260);
    }
    if (params.businessId) rememberPickedBranch(params.businessId, branch.id);
  }, [params.businessId]);

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
    setSelectedId('');
    if (points.length > 1) {
      mapRef.current?.fitToCoordinates(points, {
        edgePadding: {
          top: Math.max(headerBottom, 72) + 28,
          right: 44,
          bottom: 40 + Math.max(insets.bottom, 12),
          left: 44,
        },
        animated: true,
      });
    } else if (points.length === 1) {
      mapRef.current?.animateToRegion(regionAround(points[0], 0.015), 260);
    }
  }, [headerBottom, insets.bottom, points]);

  const openDetail = useCallback(() => {
    if (params.businessId && current) rememberPickedBranch(params.businessId, current.id);
    router.back();
  }, [current, params.businessId, router]);

  return (
    <View style={styles.screen}>
      <Maps.default
        ref={mapRef}
        provider={mapProvider()}
        style={StyleSheet.absoluteFill}
        initialRegion={branchRegion ?? regionAround(TEL_AVIV)}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onMapReady={() => {
          mapReadyRef.current = true;
          frameBranches();
        }}
        onRegionChangeComplete={setRegion}
        onPress={(event) => {
          if (event.nativeEvent.action === 'marker-press') return;
          closePreview();
        }}
        mapPadding={{
          top: headerBottom,
          right: 0,
          bottom: previewOpen ? 160 + insets.bottom : Math.max(insets.bottom, 24),
          left: 0,
        }}
        {...themedMapProps(isDark)}
      >
        {branches.map((branch) => {
          const point = branchPoint(branch);
          if (!point) return null;
          return (
            <BranchMarker
              key={branch.id}
              id={branch.id}
              point={point}
              selected={previewOpen && branch.id === selectedId}
              onPress={() => select(branch)}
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

      <View
        style={[styles.header, rowDir, { paddingTop: insets.top + 8 }]}
        onLayout={(event) => {
          const { y, height } = event.nativeEvent.layout;
          const bottom = Math.round(y + height);
          setHeaderBottom((value) => (value === bottom ? value : bottom));
        }}
      >
        <HeaderIconButton onPress={() => router.back()} accessibilityLabel={t('map.back')}>
          <Ionicons name={chevronBackIcon()} size={HEADER_ICON_BTN.iconSize} color={styles.headerIcon.color} />
        </HeaderIconButton>
        <View style={styles.headerTitle}>
          <HeaderTitle hasTrailing={false}>{t('map.branches')}</HeaderTitle>
        </View>
      </View>

      {previewOpen && previewPlace ? (
        <MapPlacePreview bottomInset={insets.bottom}>
          <MapPlacePreviewCard place={previewPlace} onPress={openDetail} />
        </MapPlacePreview>
      ) : null}
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    header: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 20,
      elevation: 24,
      alignItems: 'center',
      gap: TITLE_FROM_ARROW,
      paddingHorizontal: 20,
      paddingBottom: 12,
      backgroundColor: c.surface,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
    },
    headerTitle: {
      flex: 1,
      minWidth: 0,
    },
    headerIcon: {
      color: c.primaryText,
    },
    screen: {
      flex: 1,
      backgroundColor: c.background,
    },
  });
}
