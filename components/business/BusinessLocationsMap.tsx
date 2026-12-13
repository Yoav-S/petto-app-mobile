import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { type ThemeColors } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { Maps, themedMapProps } from '@/components/map/nativeMap';
import { BranchPinView, useMarkerTracking } from '@/components/map/MapMarkers';
import type { PlaceLocation } from '@/services/places';
import { branchPoint, regionForPoints, type LatLng } from '@/utils/mapGeo';

const MAP_HEIGHT = 168;

function Pin({ point, selected, onPress }: { point: LatLng; selected: boolean; onPress?: () => void }) {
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

/**
 * Still preview of this business's branches. Pins switch the branch in place;
 * panning and zooming live on the full map behind View map.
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
  const pinned = useMemo(
    () => branches
      .map((branch) => ({ branch, point: branchPoint(branch) }))
      .filter((row): row is { branch: PlaceLocation; point: LatLng } => row.point != null),
    [branches],
  );
  const region = useMemo(() => regionForPoints(pinned.map((row) => row.point)), [pinned]);
  if (!Maps || !region) return null;
  return (
    <View style={styles.frame}>
      <Maps.default
        style={StyleSheet.absoluteFill}
        region={region}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        showsCompass={false}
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
