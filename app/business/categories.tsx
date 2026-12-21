import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import CategoryTile from '@/components/home/CategoryTile';
import { CATEGORY_ART } from '@/components/business/categoryArt';
import { placeCategoryLabel } from '@/utils/placeCategoryLabel';
import { emptyCategoryCounts, listCategoryCounts, readLastNearbyCoords, type BusinessCategory } from '@/services/places';
import { t } from '@/i18n';
import { useLocale } from '@/context/LocaleContext';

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
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const [counts, setCounts] = useState<Record<string, number>>(emptyCategoryCounts);

  useEffect(() => {
    let cancelled = false;
    void listCategoryCounts(readLastNearbyCoords())
      .then((next) => {
        if (!cancelled) setCounts(next);
      })
      .catch(() => {
        if (!cancelled) setCounts(emptyCategoryCounts());
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('home.categories')} rounded />
      <ScrollView contentContainerStyle={[styles.grid, isRTL ? styles.gridRtl : null]}>
        {CATEGORIES.map((category) => (
          <View key={category} style={styles.cell}>
            <CategoryTile
              wide
              label={placeCategoryLabel(category)}
              art={CATEGORY_ART[category]}
              count={typeof counts[category] === 'number' ? counts[category] : null}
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
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 32,
      gap: 12,
    },
    gridRtl: {
      flexDirection: 'row-reverse',
    },
    cell: {
      width: '47.5%',
      flexGrow: 1,
    },
  });
