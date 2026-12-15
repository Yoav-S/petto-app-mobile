import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';

const PREVIEW_BOTTOM = 50;

/**
 * Compact business preview pinned above the bottom of the map.
 * The map stays visible around the card.
 */
export default function MapPlacePreview({
  bottomInset,
  children,
}: {
  bottomInset: number;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.layer} pointerEvents="box-none">
      <Animated.View
        style={[styles.card, { bottom: Math.max(PREVIEW_BOTTOM, bottomInset) }]}
        entering={SlideInDown.duration(220)}
        exiting={SlideOutDown.duration(180)}
        pointerEvents="box-none"
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    zIndex: 8,
    elevation: 20,
  },
  card: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
});
