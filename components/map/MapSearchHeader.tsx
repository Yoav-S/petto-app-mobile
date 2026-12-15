import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { BlurViewProps } from 'expo-blur';
import { Search, X } from 'lucide-react-native';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useTheme, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import HeaderIconButton, { HEADER_ICON_BTN, HEADER_ICON_BTN_SHADOW } from '@/components/ui/HeaderIconButton';
import { chevronBackIcon, headerRowDirection, textAlignStart } from '@/utils/rtl';
import { t } from '@/i18n';

const blurModule = requireOptionalNativeModule('ExpoBlurView')
  ? (require('expo-blur') as { BlurView?: React.ComponentType<BlurViewProps>; default?: React.ComponentType<BlurViewProps> })
  : null;
const BlurView = blurModule?.BlurView ?? blurModule?.default ?? null;

export type MapChip = {
  key: string;
  label: string;
  active: boolean;
  onPress: () => void;
};

/**
 * Back + search on one row, quick filters under it. Stays pinned over the
 * map in every sheet state. Only the row is reversed in Hebrew; the chip
 * track mirrors through its own `direction`, like the home carousels.
 */
export default function MapSearchHeader({
  top,
  query,
  onChangeQuery,
  onBack,
  chips,
  title,
  onLayoutHeight,
}: {
  top: number;
  query?: string;
  onChangeQuery?: (value: string) => void;
  onBack: () => void;
  chips?: MapChip[];
  /** Replaces the search field (business locations map). */
  title?: string;
  onLayoutHeight: (bottom: number) => void;
}) {
  const { isRTL } = useLocale();
  const colors = useColors();
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const rowDir = headerRowDirection(isRTL);
  return (
    <View
      style={[styles.wrap, { paddingTop: top + 8 }]}
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout;
        onLayoutHeight(Math.round(y + height));
      }}
    >
      <View style={[styles.row, rowDir]}>
        <HeaderIconButton onPress={onBack} accessibilityLabel={t('map.back')}>
          <Ionicons name={chevronBackIcon()} size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
        </HeaderIconButton>
        {title != null ? (
          <View style={[styles.field, styles.titleField]}>
            <Text style={[styles.title, textAlignStart()]} numberOfLines={1}>
              {title}
            </Text>
          </View>
        ) : (
          <View style={[styles.field, rowDir]}>
            <Search size={18} color={colors.secondaryText} />
            <TextInput
              value={query}
              onChangeText={onChangeQuery}
              placeholder={t('map.search_placeholder')}
              placeholderTextColor={colors.secondaryText}
              style={[styles.input, textAlignStart()]}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              accessibilityLabel={t('map.search_placeholder')}
            />
            {query ? (
              <Pressable
                onPress={() => onChangeQuery?.('')}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('map.clear_search')}
                style={styles.clear}
              >
                <X size={14} color={colors.surface} strokeWidth={3} />
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
      {chips?.length ? (
        <View style={[styles.chipsTrack, { direction: isRTL ? 'rtl' : 'ltr' }]}>
          <ScrollView
            key={isRTL ? 'chips-rtl' : 'chips-ltr'}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chips}
          >
            {chips.map((chip) => (
              <Pressable
                key={chip.key}
                onPress={chip.onPress}
                style={[styles.chip, chip.active ? styles.chipOn : null]}
                accessibilityRole="button"
                accessibilityState={{ selected: chip.active }}
              >
                {!chip.active && BlurView ? (
                  <BlurView
                    pointerEvents="none"
                    intensity={40}
                    tint={isDark ? 'dark' : 'light'}
                    experimentalBlurMethod="dimezisBlurView"
                    style={StyleSheet.absoluteFill}
                  />
                ) : null}
                <Text style={[styles.chipText, chip.active ? styles.chipTextOn : null]} numberOfLines={1}>
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    wrap: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 20,
      elevation: 24,
      gap: 10,
      paddingBottom: 22,
      backgroundColor: c.surface,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      ...HEADER_ICON_BTN_SHADOW,
    },
    row: {
      paddingHorizontal: 20,
      alignItems: 'center',
      gap: 10,
    },
    field: {
      flex: 1,
      height: 48,
      borderRadius: 12,
      paddingHorizontal: 12,
      alignItems: 'center',
      gap: 8,
      backgroundColor: c.surface,
      ...HEADER_ICON_BTN_SHADOW,
    },
    titleField: {
      justifyContent: 'center',
      alignItems: 'stretch',
    },
    title: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 22,
      color: c.primaryText,
    },
    input: {
      flex: 1,
      height: 48,
      paddingVertical: 0,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    clear: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: c.secondaryText,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipsTrack: {
      minHeight: 32,
    },
    chips: {
      paddingHorizontal: 20,
      alignItems: 'center',
      gap: 4,
    },
    chip: {
      height: 32,
      borderRadius: 10,
      paddingTop: 6,
      paddingRight: 8,
      paddingBottom: 6,
      paddingLeft: 8,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center',
      overflow: 'hidden',
      backgroundColor: c.background,
    },
    chipOn: {
      backgroundColor: c.button.primaryBg,
    },
    chipText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
      includeFontPadding: false,
    },
    chipTextOn: {
      color: '#F6F7F9',
    },
  });
}
