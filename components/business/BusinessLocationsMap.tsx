import React, { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type MapViewType from 'react-native-maps';
import { type ThemeColors } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { Maps, mapProvider, themedMapProps } from '@/components/map/nativeMap';
import { BRANCH_PIN_IMAGE, BRANCH_PIN_SELECTED_IMAGE } from '@/components/map/MapMarkers';
import type { PlaceLocation } from '@/services/places';
import { branchPoint, regionForPoints, type LatLng } from '@/utils/mapGeo';

const MAP_HEIGHT = 168;
/** 48 content + soft shadow padding (see render-branch-pin.py). */
const CURRENT_PIN = 56;
const OTHER_PIN = 24;

function Pin({ point, selected, onPress }: { point: LatLng; selected: boolean; onPress?: () => void }) {
  if (!Maps) return null;
  const size = selected ? CURRENT_PIN : OTHER_PIN;
  return (
    <Maps.Marker
      coordinate={point}
      anchor={{ x: 0.5, y: 0.5 }}
      image={selected ? BRANCH_PIN_SELECTED_IMAGE : BRANCH_PIN_IMAGE}
      tracksViewChanges={false}
      style={{ width: size, height: size }}
      zIndex={selected ? 10 : 1}
      onPress={onPress}
    />
  );
}

/**
 * Interactive preview of this business's branches. Pan and zoom to reach far
 * pins; tapping a pin opens the full Our Locations map for that branch.
 */
export default function BusinessLocationsMap({
  branches,
  selectedId,
  onSelect,
}: {
  branches: PlaceLocation[];
  selectedId: string | null;
  onSelect?: (branch: PlaceLocation) => void;
}) {
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const mapRef = useRef<MapViewType>(null);
  const pinned = useMemo(
    () => branches
      .map((branch) => ({ branch, point: branchPoint(branch) }))
      .filter((row): row is { branch: PlaceLocation; point: LatLng } => row.point != null),
    [branches],
  );
  const initialRegion = useMemo(() => regionForPoints(pinned.map((row) => row.point)), [pinned]);
  if (!initialRegion) return null;
  return (
    <View
      style={styles.frame}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
    >
      <Maps.default
        ref={mapRef}
        provider={mapProvider()}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        scrollEnabled
        zoomEnabled
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsCompass={false}
        moveOnMarkerPress={false}
        {...themedMapProps(isDark)}
      >
        {pinned.map(({ branch, point }) => (
          <Pin
            key={branch.id}
            point={point}
            selected={branch.id === selectedId}
            onPress={onSelect ? () => onSelect(branch) : undefined}
          />
        ))}
      </Maps.default>
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    frame: {
      height: MAP_HEIGHT,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.border,
    },
  });
}
