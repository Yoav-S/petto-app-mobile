import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  PLACE_MARKER_EMPTY,
  sizedPlaceMarkerImage,
  sizedUserLocationImage,
} from '@/components/map/placeMarkerImage';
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

/** Figma business marker: 44×44, r10, p3, #FAFBFC. Width/height must be explicit or Android snapshots a quarter. */
const MARKER = 44;
const MARKER_PAD = 3;
const MARKER_PHOTO = MARKER - MARKER_PAD * 2;
/** Room for the Figma shadow so the native snapshot is not clipped. */
const MARKER_SHADOW = 6;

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
  return (
    <View
      style={[styles.placeHit, { width: MARKER + MARKER_SHADOW * 2, height: MARKER + MARKER_SHADOW * 2 }]}
      collapsable={false}
    >
      <View style={[styles.placeFrame, selected ? styles.placeFrameSelected : null]} collapsable={false}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.placePhoto}
            resizeMode="cover"
            onLoad={onImageLoad}
          />
        ) : (
          <Image
            source={require('@/assets/images/business-photo-placeholder.png')}
            style={styles.placePlaceholder}
            resizeMode="contain"
            onLoad={onImageLoad}
          />
        )}
      </View>
    </View>
  );
}

/** Native marker image: 220 circle at #004741 / 10%, 16 dot, shadows included. */
export const USER_LOCATION_IMAGE = require('@/assets/images/user-location.png');
/** Other branch: 24 green pin. Current branch: 48 halo @ 0.1 + green pin. */
export const BRANCH_PIN_IMAGE = require('@/assets/images/branch-pin.png');
export const BRANCH_PIN_SELECTED_IMAGE = require('@/assets/images/branch-pin-selected.png');
export const PLACE_MARKER_PLACEHOLDER = require('@/assets/images/business-photo-placeholder.png');

export function usePlaceMarkerImage(uri: string | null, zoom = 1) {
  const [source, setSource] = useState<number | { uri: string }>(PLACE_MARKER_EMPTY);
  useEffect(() => {
    let live = true;
    void sizedPlaceMarkerImage(uri, zoom)
      .then((local) => {
        if (live && local) setSource({ uri: local });
      })
      .catch(() => {
        if (live) setSource(PLACE_MARKER_EMPTY);
      });
    return () => {
      live = false;
    };
  }, [uri, zoom]);
  return source;
}

export function useUserLocationImage(zoom = 1) {
  const [source, setSource] = useState<number | { uri: string }>(USER_LOCATION_IMAGE);
  useEffect(() => {
    let live = true;
    if (zoom >= 0.999) {
      setSource(USER_LOCATION_IMAGE);
      return;
    }
    void sizedUserLocationImage(zoom)
      .then((local) => {
        if (live && local) setSource({ uri: local });
      })
      .catch(() => {
        if (live) setSource(USER_LOCATION_IMAGE);
      });
    return () => {
      live = false;
    };
  }, [zoom]);
  return source;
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
    placeHit: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeFrame: {
      width: MARKER,
      height: MARKER,
      borderRadius: 10,
      padding: MARKER_PAD,
      backgroundColor: '#FAFBFC',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000000',
      shadowOffset: { width: 1, height: 3 },
      shadowOpacity: 0x1a / 255,
      shadowRadius: 5,
      elevation: 3,
    },
    placeFrameSelected: {
      borderWidth: 2,
      borderColor: c.brand,
      padding: MARKER_PAD - 1,
    },
    placePhoto: {
      width: MARKER_PHOTO,
      height: MARKER_PHOTO,
      borderRadius: 7,
    },
    placePlaceholder: {
      width: 22,
      height: 22,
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
