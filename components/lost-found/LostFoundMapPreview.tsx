import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { MapPin } from 'lucide-react-native';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import {
  OSM_TILE_HEADERS,
  OSM_TILE_SIZE,
  fitPins,
  tilesForView,
  worldPixel,
} from '@/utils/osmTiles';

const PIN = 28;

export default function LostFoundMapPreview({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const pin = useMemo(() => ({ latitude, longitude }), [latitude, longitude]);
  const fitted = useMemo(
    () => fitPins([pin], size.width, size.height, 28),
    [pin, size.height, size.width],
  );
  const tiles = useMemo(
    () => tilesForView(fitted.origin, size.width, size.height, fitted.zoom, 1),
    [fitted.origin, fitted.zoom, size.height, size.width],
  );
  const pixel = worldPixel(pin, fitted.zoom);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    const next = { width: Math.round(width), height: Math.round(height) };
    setSize((current) =>
      current.width === next.width && current.height === next.height ? current : next,
    );
  };

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      {tiles.map((tile) => (
        <Image
          key={tile.key}
          source={{ uri: tile.uri, headers: OSM_TILE_HEADERS }}
          recyclingKey={tile.key}
          cachePolicy="memory-disk"
          style={{
            position: 'absolute',
            left: tile.left,
            top: tile.top,
            width: OSM_TILE_SIZE,
            height: OSM_TILE_SIZE,
          }}
        />
      ))}
      {size.width > 0 ? (
        <View
          pointerEvents="none"
          style={[
            styles.pin,
            {
              left: pixel.x - fitted.origin.x - PIN / 2,
              top: pixel.y - fitted.origin.y - PIN,
            },
          ]}
        >
          <MapPin size={16} color="#FFFFFF" strokeWidth={2.2} />
        </View>
      ) : null}
      <Text
        style={[styles.credit, isRTL ? styles.creditRtl : styles.creditLtr, { color: colors.secondaryText }]}
        pointerEvents="none"
      >
        © OpenStreetMap
      </Text>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      height: 148,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: c.border,
    },
    pin: {
      position: 'absolute',
      width: PIN,
      height: PIN,
      borderRadius: PIN / 2,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    credit: {
      position: 'absolute',
      bottom: 6,
      fontFamily: 'Rubik-Regular',
      fontSize: 9,
      lineHeight: 12,
    },
    creditLtr: {
      left: 8,
    },
    creditRtl: {
      right: 8,
    },
  });
