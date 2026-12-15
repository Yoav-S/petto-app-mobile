import React, { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type MapView from 'react-native-maps';
import type { LatLng } from '@/utils/mapGeo';

/**
 * Android snapshots custom Marker children into a bitmap that is too small,
 * so only the top-left quarter of a business photo is drawn. These markers
 * are real views placed from the map's screen point, so the full layout shows.
 */
export function MapProjected({
  mapRef,
  tick,
  coordinate,
  width,
  height,
  anchor = { x: 0.5, y: 0.5 },
  zIndex = 1,
  onPress,
  children,
}: {
  mapRef: RefObject<MapView | null>;
  tick: number;
  coordinate: LatLng;
  width: number;
  height: number;
  anchor?: { x: number; y: number };
  zIndex?: number;
  onPress?: () => void;
  children: ReactNode;
}) {
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let live = true;
    const map = mapRef.current;
    if (!map) return;
    void map.pointForCoordinate(coordinate).then((next) => {
      if (!live || !Number.isFinite(next.x) || !Number.isFinite(next.y)) return;
      setPoint({ x: next.x, y: next.y });
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [coordinate.latitude, coordinate.longitude, mapRef, tick]);

  if (!point) return null;

  const frame = {
    position: 'absolute' as const,
    left: point.x - width * anchor.x,
    top: point.y - height * anchor.y,
    width,
    height,
    zIndex,
  };

  if (!onPress) {
    return (
      <View pointerEvents="none" style={frame}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={frame}
      accessibilityRole="button"
    >
      {children}
    </Pressable>
  );
}

export function MapProjectedLayer({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="box-none" style={styles.layer}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    elevation: 2,
  },
});
