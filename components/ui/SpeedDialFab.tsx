import React, { useEffect, useState } from 'react';
import {
  type ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, ltrLock, textAlignStart } from '@/utils/rtl';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Figma 375×812: 56×56 at left 299 / top 728 → right 20, bottom 28. */
export const ADD_FAB = {
  size: 56,
  radius: 16,
  padding: 16,
  iconSize: 24,
  right: 20,
  bottom: 28,
  menuGap: 12,
  /** Figma menu chip — each row sizes to its label. */
  menuItemH: 48,
  menuItemRadius: 12,
  menuItemPadH: 14,
  menuItemGap: 10,
  animMs: 200,
  menuIcon: 22,
} as const;

/** @deprecated use ADD_FAB.bottom */
export const ADD_FAB_BOTTOM = ADD_FAB.bottom;
/** @deprecated use ADD_FAB.right */
export const ADD_FAB_RIGHT = ADD_FAB.right;

export interface SpeedDialItem {
  key: string;
  label: string;
  onPress: () => void;
  icon?: ImageSourcePropType;
}

interface SpeedDialFabProps {
  items: SpeedDialItem[];
  accessibilityLabel?: string;
  style?: ViewStyle;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Distance from the screen bottom to the button. Omit for the default corner. */
  bottom?: number;
  /** Menu row press feedback. 1 keeps the row the same color. */
  menuActiveOpacity?: number;
}

/**
 * Shared add FAB: 56×56 square, brand fill. Fixed size/position across devices.
 */
export default function SpeedDialFab({
  items,
  accessibilityLabel,
  style,
  open: openProp,
  onOpenChange,
  bottom,
  menuActiveOpacity = 0.85,
}: SpeedDialFabProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const { structuralScale, insets } = useResponsiveLayout();
  const s = structuralScale;

  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [blockTouches, setBlockTouches] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : uncontrolledOpen;

  const setOpen = (next: boolean) => {
    if (!controlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  // iOS retargets the same tap onto the home card after the menu drops
  // pointerEvents, which opens the list instead of add. Keep a full-screen
  // catcher until the close animation finishes.
  useEffect(() => {
    if (open) {
      setBlockTouches(true);
      return;
    }
    const timeout = setTimeout(() => setBlockTouches(false), ADD_FAB.animMs);
    return () => clearTimeout(timeout);
  }, [open]);

  const interceptTouches = open || blockTouches;

  const progress = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: ADD_FAB.animMs });
  }, [open, progress]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const menuStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: interpolate(progress.value, [0, 1], [8, 0]) }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(progress.value, [0, 1], [0, 45])}deg` }],
  }));

  const close = () => setOpen(false);
  const toggle = () => setOpen(!open);
  const direct = items.length === 1;

  const onFabPress = () => {
    if (direct) {
      items[0].onPress();
      return;
    }
    toggle();
  };

  return (
    <View
      style={[
        styles.layer,
        ltrLock(),
        {
          zIndex: interceptTouches ? 100 : 30,
          elevation: interceptTouches ? 100 : 30,
        },
      ]}
      pointerEvents="box-none"
    >
      <AnimatedPressable
        style={[styles.scrim, scrimStyle]}
        pointerEvents={interceptTouches ? 'auto' : 'none'}
        onPress={close}
      />

      <View
        style={[
          styles.anchor,
          {
            ...(isRTL
              ? { left: PAGE_HORIZONTAL_PADDING }
              : { right: PAGE_HORIZONTAL_PADDING }),
            bottom: bottom ?? Math.max(ADD_FAB.bottom * s, 16 + insets.bottom),
            alignItems: isRTL ? 'flex-start' : 'flex-end',
          },
          style,
        ]}
        pointerEvents="box-none"
      >
        <Animated.View
          style={[
            styles.menu,
            isRTL ? styles.menuRtl : null,
            { gap: ADD_FAB.menuGap * s, marginBottom: ADD_FAB.menuGap * s },
            menuStyle,
          ]}
          pointerEvents={open && !direct ? 'box-none' : 'none'}
        >
          {items.map((item) => (
            <TouchableOpacity
              key={item.key}
              style={[styles.menuItem, headerRowDirection(isRTL), isRTL ? styles.menuItemRtl : null]}
              onPress={() => {
                item.onPress();
                requestAnimationFrame(() => close());
              }}
              activeOpacity={menuActiveOpacity}
            >
              {item.icon ? (
                <Image
                  source={item.icon}
                  style={styles.menuIcon}
                  contentFit="contain"
                />
              ) : null}
              <Text
                style={[styles.menuLabel, textAlignStart()]}
                numberOfLines={1}
                ellipsizeMode="clip"
                textBreakStrategy="simple"
                android_hyphenationFrequency="none"
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </Animated.View>

        <TouchableOpacity
          style={[
            styles.btn,
            {
              width: ADD_FAB.size * s,
              height: ADD_FAB.size * s,
              borderRadius: ADD_FAB.radius * s,
            },
          ]}
          onPress={onFabPress}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? (direct ? items[0].label : undefined)}
          accessibilityState={{ expanded: direct ? false : open }}
        >
          <Animated.View style={iconStyle}>
            <Ionicons name="add" size={ADD_FAB.iconSize} color={colors.button.primaryText} />
          </Animated.View>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    layer: {
      ...StyleSheet.absoluteFillObject,
    },
    scrim: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: c.overlay,
    },
    anchor: {
      position: 'absolute',
    },
    menu: {
      alignItems: 'flex-end',
    },
    menuRtl: {
      alignItems: 'flex-start',
    },
    menuItem: {
      alignItems: 'center',
      alignSelf: 'flex-end',
      height: ADD_FAB.menuItemH,
      gap: ADD_FAB.menuItemGap,
      paddingHorizontal: ADD_FAB.menuItemPadH,
      borderRadius: ADD_FAB.menuItemRadius,
      backgroundColor: c.surface,
      shadowColor: '#1F1F1F',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      boxShadow: '0px 3px 8px rgba(31, 31, 31, 0.060)',
      elevation: 4,
    },
    menuItemRtl: {
      alignSelf: 'flex-start',
    },
    menuIcon: {
      width: ADD_FAB.menuIcon,
      height: ADD_FAB.menuIcon,
    },
    menuLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 13,
      lineHeight: 16,
      color: c.primaryText,
      flexShrink: 0,
    },
    btn: {
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#1F1F1F',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      boxShadow: '0px 3px 8px rgba(31, 31, 31, 0.060)',
      elevation: 6,
    },
  });
