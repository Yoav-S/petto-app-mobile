import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { MapPin } from 'lucide-react-native';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { formatDecimal } from '@/utils/localeFormat';

/**
 * Native markers are snapshots of their view. Keep tracking until the photo
 * and icons have drawn, then freeze so panning stays smooth.
 */
export function useMarkerTracking(...deps: unknown[]): [boolean, () => void] {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    setTracking(true);
    const timer = setTimeout(() => setTracking(false), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [tracking, () => setTimeout(() => setTracking(false), 250)];
}

const THUMB = 44;
const THUMB_SELECTED = 56;

export function PlaceMarkerView({
  image,
  selected,
  onImageLoad,
}: {
  image: string | null;
  selected: boolean;
  onImageLoad?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const size = selected ? THUMB_SELECTED : THUMB;
  return (
    <View style={styles.markerWrap} collapsable={false}>
      <View
        style={[
          styles.thumbFrame,
          { width: size, height: size, borderRadius: size / 3 },
          selected ? styles.thumbFrameSelected : null,
        ]}
      >
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.thumb}
            contentFit="cover"
            cachePolicy="memory-disk"
            onLoad={onImageLoad}
          />
        ) : (
          <Image
            source={require('@/assets/images/business-photo-placeholder.png')}
            style={styles.thumbPlaceholder}
            contentFit="contain"
            onLoad={onImageLoad}
          />
        )}
      </View>
      <View style={[styles.tail, selected ? styles.tailSelected : null]} />
    </View>
  );
}

export function ClusterMarkerView({ count }: { count: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.cluster} collapsable={false}>
      <Text style={styles.clusterText}>{formatDecimal(count)}</Text>
    </View>
  );
}

export function BranchPinView({ selected }: { selected: boolean }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.markerWrap} collapsable={false}>
      <View style={[styles.pin, selected ? styles.pinSelected : null]}>
        <MapPin
          size={selected ? 20 : 16}
          color={selected ? colors.button.primaryText : colors.brand}
          strokeWidth={2.2}
        />
      </View>
      <View style={[styles.tail, selected ? styles.tailSelected : null]} />
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    markerWrap: {
      alignItems: 'center',
      paddingHorizontal: 4,
      paddingTop: 4,
    },
    thumbFrame: {
      overflow: 'hidden',
      borderWidth: 3,
      borderColor: c.surface,
      backgroundColor: c.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbFrameSelected: {
      borderColor: c.brand,
    },
    thumb: {
      width: '100%',
      height: '100%',
    },
    thumbPlaceholder: {
      width: '60%',
      height: '60%',
    },
    tail: {
      width: 10,
      height: 10,
      marginTop: -6,
      transform: [{ rotate: '45deg' }],
      backgroundColor: c.surface,
    },
    tailSelected: {
      backgroundColor: c.brand,
    },
    cluster: {
      minWidth: 40,
      height: 40,
      borderRadius: 20,
      paddingHorizontal: 10,
      borderWidth: 3,
      borderColor: c.surface,
      backgroundColor: c.button.primaryBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    clusterText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.button.primaryText,
      includeFontPadding: false,
    },
    pin: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: c.brand,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pinSelected: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderColor: c.surface,
      backgroundColor: c.brand,
    },
  });
}
