import React from 'react';
import { View, Pressable, StyleSheet, Text } from 'react-native';
import { Image } from 'expo-image';
import type { ImageSourcePropType } from 'react-native';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import CategoryLabel from '@/components/home/CategoryLabel';

/** Exact Figma category tile — never shrinks in the horizontal scroller. */
export const CATEGORY_TILE = {
  width: 126,
  height: 154,
  gap: 10,
  radius: 12,
  padTop: 12,
  padBottom: 12,
  padLeft: 12,
  padRight: 0,
  artW: 46,
  artH: 61,
} as const;

type Props = {
  label: string;
  art: ImageSourcePropType;
  onPress: () => void;
  backgroundColor?: string;
  count?: number | null;
  wide?: boolean;
};

export default function CategoryTile({ label, art, onPress, backgroundColor, count, wide }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();

  return (
    // Fixed 126×154 shell. Physical LTR container + explicit RTL mirror so
    // icon and label sit on the right in Hebrew without textAlign flipping.
    <View
      style={[styles.shell, wide ? styles.shellWide : null, backgroundColor ? { backgroundColor } : null]}
      collapsable={false}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.hit,
          isRTL ? styles.hitRtl : styles.hitLtr,
          pressed ? styles.hitPressed : null,
        ]}
      >
        <View style={styles.artRow}>
          <Image
            source={art}
            style={[styles.art, isRTL ? styles.alignEnd : styles.alignStart]}
            contentFit="contain"
          />
          {typeof count === 'number' ? (
            <View style={styles.count}>
              <Text style={styles.countText}>{count}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.labelWrap}>
          <CategoryLabel
            maxWidth={wide ? 220 : CATEGORY_TILE.width - CATEGORY_TILE.padLeft - 8}
          >
            {label}
          </CategoryLabel>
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
      overflow: 'hidden',
      direction: 'ltr',
    },
    hit: {
      flex: 1,
      width: '100%',
      height: '100%',
      paddingTop: CATEGORY_TILE.padTop,
      paddingBottom: CATEGORY_TILE.padBottom,
      justifyContent: 'flex-start',
      gap: CATEGORY_TILE.gap,
    },
    hitLtr: {
      paddingLeft: CATEGORY_TILE.padLeft,
      paddingRight: 8,
      alignItems: 'flex-start',
    },
    hitRtl: {
      paddingLeft: 8,
      paddingRight: CATEGORY_TILE.padLeft,
      alignItems: 'flex-end',
    },
    hitPressed: {
      opacity: 0.85,
    },
    shellWide: {
      width: '100%',
      minWidth: 0,
      maxWidth: '100%',
      height: 186,
      minHeight: 186,
      maxHeight: 186,
    },
    artRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      width: '100%',
    },
    count: {
      minWidth: 28,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.brand,
    },
    countText: {
      color: '#FFFFFF',
      fontSize: 11,
      lineHeight: 14,
    },
    art: {
      width: CATEGORY_TILE.artW,
      height: CATEGORY_TILE.artH,
      flexGrow: 0,
      flexShrink: 0,
    },
    alignStart: {
      alignSelf: 'flex-start',
    },
    alignEnd: {
      alignSelf: 'flex-end',
    },
    labelWrap: {
      marginTop: 'auto',
      alignSelf: 'stretch',
      width: '100%',
      flexGrow: 0,
      flexShrink: 0,
    },
  });
