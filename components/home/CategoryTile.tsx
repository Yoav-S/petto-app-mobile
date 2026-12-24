import React, { useEffect, useRef, useState } from 'react';
import { Animated, View, Pressable, StyleSheet, Text } from 'react-native';
import { Image } from 'expo-image';
import type { ImageSourcePropType } from 'react-native';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import CategoryLabel from '@/components/home/CategoryLabel';
import { headerRowDirection } from '@/utils/rtl';

/** VER 2.0 Figma home category tile: 126×146, 8px pad, 8px gap. */
export const CATEGORY_TILE = {
  width: 126,
  height: 146,
  gap: 8,
  radius: 12,
  pad: 8,
  artW: 46,
  artH: 61,
  emoji: 46,
} as const;

/** VER 2.0 Figma See all tile: 164×186, 16px pad. */
export const CATEGORY_TILE_WIDE = {
  height: 186,
  pad: 16,
  artW: 56,
  artH: 74,
  emoji: 56,
} as const;

type Props = {
  label: string;
  art?: ImageSourcePropType;
  emoji?: string;
  onPress: () => void;
  backgroundColor?: string;
  count?: number | null;
  countLoading?: boolean;
  wide?: boolean;
};

function CountSkeleton() {
  const styles = useThemedStyles(makeStyles);
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  return <Animated.View style={[styles.count, styles.countSkeleton, { opacity: pulse }]} />;
}

export default function CategoryTile({
  label,
  art,
  emoji,
  onPress,
  backgroundColor,
  count,
  countLoading,
  wide,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const [tileWidth, setTileWidth] = useState(wide ? 164 : CATEGORY_TILE.width);
  const pad = wide ? CATEGORY_TILE_WIDE.pad : CATEGORY_TILE.pad;
  const labelWidth = Math.max(0, tileWidth - pad * 2);

  return (
    <View
      style={[styles.shell, wide ? styles.shellWide : null, backgroundColor ? { backgroundColor } : null]}
      collapsable={false}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next > 0) setTileWidth((current) => (current === next ? current : next));
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.hit,
          wide ? styles.hitWide : styles.hitHome,
          pressed ? styles.hitPressed : null,
        ]}
      >
        <View style={[styles.artRow, headerRowDirection(isRTL)]}>
          {art ? (
            <Image
              source={art}
              style={wide ? styles.artWide : styles.art}
              contentFit="contain"
            />
          ) : (
            <Text
              style={[styles.emoji, wide ? styles.emojiWide : null]}
              allowFontScaling={false}
            >
              {emoji}
            </Text>
          )}
          {countLoading ? (
            <CountSkeleton />
          ) : typeof count === 'number' ? (
            <View style={styles.count}>
              <Text style={styles.countText}>{count}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.labelWrap}>
          <CategoryLabel maxWidth={labelWidth}>{label}</CategoryLabel>
        </View>
      </Pressable>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    shell: {
      width: CATEGORY_TILE.width,
      height: CATEGORY_TILE.height,
      minWidth: CATEGORY_TILE.width,
      maxWidth: CATEGORY_TILE.width,
      minHeight: CATEGORY_TILE.height,
      maxHeight: CATEGORY_TILE.height,
      flexGrow: 0,
      flexShrink: 0,
      borderRadius: CATEGORY_TILE.radius,
      backgroundColor: c.background,
      overflow: 'visible',
      direction: 'ltr',
    },
    hit: {
      flex: 1,
      width: '100%',
      height: '100%',
      justifyContent: 'flex-start',
    },
    hitHome: {
      padding: CATEGORY_TILE.pad,
    },
    hitWide: {
      padding: CATEGORY_TILE_WIDE.pad,
    },
    hitPressed: {
      opacity: 0.85,
    },
    shellWide: {
      width: '100%',
      minWidth: 0,
      maxWidth: '100%',
      height: CATEGORY_TILE_WIDE.height,
      minHeight: CATEGORY_TILE_WIDE.height,
      maxHeight: CATEGORY_TILE_WIDE.height,
    },
    artRow: {
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      width: '100%',
      overflow: 'visible',
    },
    count: {
      minWidth: 28,
      height: 20,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brand,
    },
    countText: {
      color: '#FFFFFF',
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      includeFontPadding: false,
    },
    countSkeleton: {
      backgroundColor: c.panel,
    },
    art: {
      width: CATEGORY_TILE.artW,
      height: CATEGORY_TILE.artH,
      flexGrow: 0,
      flexShrink: 0,
    },
    artWide: {
      width: CATEGORY_TILE_WIDE.artW,
      height: CATEGORY_TILE_WIDE.artH,
      flexGrow: 0,
      flexShrink: 0,
    },
    emoji: {
      fontSize: CATEGORY_TILE.emoji,
      lineHeight: CATEGORY_TILE.emoji + 10,
      height: CATEGORY_TILE.emoji + 10,
      includeFontPadding: false,
      textAlignVertical: 'center',
    },
    emojiWide: {
      fontSize: CATEGORY_TILE_WIDE.emoji,
      lineHeight: CATEGORY_TILE_WIDE.emoji + 12,
      height: CATEGORY_TILE_WIDE.emoji + 12,
      marginTop: -8,
    },
    labelWrap: {
      marginTop: 'auto',
      alignSelf: 'stretch',
      width: '100%',
      flexGrow: 0,
      flexShrink: 0,
    },
  });
