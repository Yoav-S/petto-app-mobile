import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { BlurViewProps } from 'expo-blur';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { type ThemeColors } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { t } from '@/i18n';

const blurModule = requireOptionalNativeModule('ExpoBlurView')
  ? (require('expo-blur') as { BlurView?: React.ComponentType<BlurViewProps>; default?: React.ComponentType<BlurViewProps> })
  : null;
const BlurView = blurModule?.BlurView ?? blurModule?.default ?? null;

/**
 * Dims and blurs everything under the pinned search bar, with the selected
 * card near the bottom. A tap on the shade dismisses; a tap on the card opens.
 */
export default function MapPlacePreview({
  top,
  bottomInset,
  onDismiss,
  children,
}: {
  /** Screen y of the pinned search and filters' bottom edge; the shade starts there. */
  top: number;
  bottomInset: number;
  onDismiss: () => void;
  children: React.ReactNode;
}) {
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.layer, { top }]} pointerEvents="box-none">
      <Animated.View
        style={StyleSheet.absoluteFill}
        entering={FadeIn.duration(180)}
        exiting={FadeOut.duration(160)}
      >
        {BlurView ? (
          <BlurView
            pointerEvents="none"
            intensity={18}
            tint={isDark ? 'dark' : 'light'}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <Pressable
          style={[StyleSheet.absoluteFill, styles.shade]}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={t('map.close_preview')}
        />
      </Animated.View>
      <Animated.View
        style={[styles.card, { paddingBottom: bottomInset + 16 }]}
        entering={SlideInDown.duration(220)}
        exiting={SlideOutDown.duration(180)}
        pointerEvents="box-none"
      >
        {children}
      </Animated.View>
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    layer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 8,
      // Android stacks by elevation; the sheet under this layer has 12.
      elevation: 20,
    },
    shade: {
      backgroundColor: c.overlay,
      opacity: 0.6,
    },
    card: {
      position: 'absolute',
      left: 20,
      right: 20,
      bottom: 0,
    },
  });
}
