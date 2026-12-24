import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomSheetModal from '@/components/ui/BottomSheetModal';
import HeaderIconButton, { HEADER_ICON_BTN, HEADER_ICON_BTN_SHADOW } from '@/components/ui/HeaderIconButton';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import type { BusinessCategory } from '@/services/places';
import { placeCategoryLabel } from '@/utils/placeCategoryLabel';
import { headerRowDirection, ltrLock } from '@/utils/rtl';

/** Sheet grid order (All + nine categories). Matches the design handoff. */
export const MAP_CATEGORY_OPTIONS: Array<{
  key: 'all' | BusinessCategory;
  emoji: string;
}> = [
  { key: 'all', emoji: '🗂️' },
  { key: 'veterinarian', emoji: '🩺' },
  { key: 'groomer', emoji: '✂️' },
  { key: 'pet_store', emoji: '🛍️' },
  { key: 'pharmacy', emoji: '💊' },
  { key: 'pet_friendly', emoji: '☕' },
  { key: 'pet_sitter', emoji: '🏡' },
  { key: 'dog_walker', emoji: '🦮' },
  { key: 'animal_shelter', emoji: '❤️' },
  { key: 'dog_trainer', emoji: '🎯' },
];

const SIDE = 20;
const ROW_H = 94;
const ROW_GAP = 8;
const FIRST_ROW_GAP = 15;
/** Keep scrolling cards from meeting the Apply button. */
const GRID_TO_APPLY = 16;

function labelFor(key: 'all' | BusinessCategory): string {
  return key === 'all' ? t('map.filter_all') : placeCategoryLabel(key);
}

/**
 * Choose categories sheet for the Discover map. Multi-select draft until Apply.
 * Closing discards. “All categories” clears every specific pick.
 */
export default function MapCategorySheet({
  visible,
  selected,
  onClose,
  onApply,
}: {
  visible: boolean;
  selected: BusinessCategory[];
  onClose: () => void;
  onApply: (next: BusinessCategory[]) => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { isRTL } = useLocale();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const contentWidth = Math.max(0, windowWidth - SIDE * 2);
  const [draft, setDraft] = useState<BusinessCategory[]>(selected);
  const rowDir = headerRowDirection(isRTL);
  const bottomPad = Math.max(insets.bottom, 16);
  const maxSheetHeight = Math.max(0, windowHeight - insets.top);

  useEffect(() => {
    if (visible) setDraft(selected);
  }, [selected, visible]);

  const rows = useMemo(() => {
    const cards = MAP_CATEGORY_OPTIONS;
    const out: typeof cards[] = [];
    for (let i = 0; i < cards.length; i += 2) out.push(cards.slice(i, i + 2));
    return out;
  }, []);

  const toggle = (key: 'all' | BusinessCategory) => {
    if (key === 'all') {
      setDraft([]);
      return;
    }
    setDraft((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const firstCardW = Math.max(0, (contentWidth - FIRST_ROW_GAP) / 2);
  const lowerCardW = Math.max(0, (contentWidth - ROW_GAP) / 2);

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <View
        style={[
          styles.sheet,
          ltrLock(),
          {
            maxHeight: maxSheetHeight,
            paddingBottom: bottomPad,
          },
        ]}
      >
        <View style={styles.handle} />
        <View style={[styles.header, rowDir]}>
          <View style={styles.headerSpacer} />
          <Text style={styles.title} numberOfLines={1}>
            {t('map.choose_categories')}
          </Text>
          <HeaderIconButton
            onPress={onClose}
            accessibilityLabel={t('map.close_categories')}
          >
            <Ionicons
              name="close"
              size={HEADER_ICON_BTN.iconSize}
              color={colors.primaryText}
            />
          </HeaderIconButton>
        </View>

        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces
        >
          <View style={[styles.grid, { width: contentWidth }]}>
            {rows.map((row, rowIndex) => {
              const gap = rowIndex === 0 ? FIRST_ROW_GAP : ROW_GAP;
              const cardW = rowIndex === 0 ? firstCardW : lowerCardW;
              return (
                <View
                  key={`row-${rowIndex}`}
                  style={[
                    styles.row,
                    rowDir,
                    {
                      gap,
                      marginBottom: rowIndex === rows.length - 1 ? 0 : ROW_GAP,
                    },
                  ]}
                >
                  {row.map((item) => {
                    const active =
                      item.key === 'all' ? draft.length === 0 : draft.includes(item.key);
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => toggle(item.key)}
                        style={[
                          styles.card,
                          { width: cardW },
                          active ? styles.cardOn : null,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={labelFor(item.key)}
                      >
                        <View style={styles.cardStack}>
                          <Text style={styles.emoji}>{item.emoji}</Text>
                          <Text style={styles.cardLabel} numberOfLines={1}>
                            {labelFor(item.key)}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.applyDock}>
          <Pressable
            style={[styles.apply, { width: contentWidth }]}
            onPress={() => onApply(draft)}
            accessibilityRole="button"
            accessibilityLabel={t('map.apply')}
          >
            <Text style={styles.applyText}>{t('map.apply')}</Text>
          </Pressable>
        </View>
      </View>
    </BottomSheetModal>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    sheet: {
      width: '100%',
      backgroundColor: c.panel,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: 'hidden',
      paddingTop: 8,
      shadowColor: '#1E1E1E',
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      boxShadow: '0px -3px 8px rgba(30, 30, 30, 0.080)',
      elevation: 12,
    },
    handle: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: 100,
      backgroundColor: c.border,
      marginBottom: 23,
    },
    header: {
      paddingHorizontal: SIDE,
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 32,
      marginBottom: 22,
    },
    headerSpacer: {
      width: HEADER_ICON_BTN.size,
    },
    title: {
      flex: 1,
      textAlign: 'center',
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      color: c.primaryText,
    },
    gridScroll: {
      flexGrow: 0,
      flexShrink: 1,
      overflow: 'hidden',
    },
    gridContent: {
      paddingHorizontal: SIDE,
      alignItems: 'center',
    },
    grid: {
      gap: 0,
    },
    row: {
      alignItems: 'stretch',
    },
    card: {
      height: ROW_H,
      borderRadius: 12,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardOn: {
      borderColor: c.brand,
    },
    cardStack: {
      height: 54,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    emoji: {
      width: 24,
      height: 24,
      fontSize: 22,
      lineHeight: 24,
      textAlign: 'center',
    },
    cardLabel: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
      textAlign: 'center',
    },
    applyDock: {
      paddingTop: GRID_TO_APPLY,
      paddingHorizontal: SIDE,
      alignItems: 'center',
      backgroundColor: c.panel,
    },
    apply: {
      ...PRIMARY_BUTTON,
      alignSelf: 'center',
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      ...HEADER_ICON_BTN_SHADOW,
    },
    applyText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 24,
      color: '#F6F7F9',
    },
  });
}
