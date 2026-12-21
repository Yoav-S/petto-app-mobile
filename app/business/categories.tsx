import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import CategoryTile from '@/components/home/CategoryTile';
import { CATEGORY_ART, CATEGORY_EMOJI } from '@/components/business/categoryArt';
import { placeCategoryLabel } from '@/utils/placeCategoryLabel';
import { listCategoryCounts, readLastNearbyCoords, type BusinessCategory } from '@/services/places';
import { t } from '@/i18n';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection } from '@/utils/rtl';

const CATEGORIES: BusinessCategory[] = [
  'veterinarian',
  'groomer',
  'pet_store',
  'pharmacy',
  'pet_friendly',
  'pet_sitter',
  'dog_walker',
  'animal_shelter',
  'dog_trainer',
];

export default function CategoriesScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setCountsLoading(true);
    void listCategoryCounts(readLastNearbyCoords())
      .then((next) => {
        if (!cancelled) setCounts(next);
      })
      .catch(() => {
        if (!cancelled) setCounts(null);
      })
      .finally(() => {
        if (!cancelled) setCountsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <View style={[styles.screen, styles.shellLtr]}>
      <SettingsHeader title={t('home.categories')} rounded />
      <ScrollView contentContainerStyle={[styles.grid, headerRowDirection(isRTL)]}>
        {CATEGORIES.map((category) => (
          <View key={category} style={styles.cell}>
            <CategoryTile
              wide
              label={placeCategoryLabel(category)}
              art={CATEGORY_ART[category]}
              emoji={CATEGORY_EMOJI[category]}
              count={!countsLoading && typeof counts?.[category] === 'number' ? counts[category] : null}
              countLoading={countsLoading}
              backgroundColor={colors.surface}
              onPress={() =>
                router.push({
                  pathname: '/business/category/[category]',
                  params: { category },
                } as never)
              }
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.background,
    },
    shellLtr: {
      direction: 'ltr',
    },
    grid: {
      flexWrap: 'wrap',
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 32,
      gap: 8,
    },
    cell: {
      width: '48%',
      flexGrow: 1,
      maxWidth: '48.8%',
    },
  });
