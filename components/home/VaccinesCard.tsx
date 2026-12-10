import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Image } from 'expo-image';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { makeHomeCardTypography } from '@/components/home/homeCardTypography';
import { homeCategoryIconBg, HOME_CATEGORY_ICONS } from '@/components/home/categoryIcons';
import { t } from '@/i18n';
import ShrinkToFitText from '@/components/ui/ShrinkToFitText';
import { useLocale } from '@/context/LocaleContext';

interface VaccinesCardProps {
  latestVaccine: {
    name: string;
    date: string;
    next_date?: string;
  } | null;
  loading: boolean;
  onPress: () => void;
}

function formatDate(isoString?: string) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  return `${day}.${month}.${year}`;
}

function CategoryIcon() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <View style={[styles.iconContainer, { backgroundColor: homeCategoryIconBg(colors).vaccines }]}>
      <Image source={HOME_CATEGORY_ICONS.vaccines} style={styles.iconImage} contentFit="contain" />
    </View>
  );
}

export default function VaccinesCard({ latestVaccine, loading, onPress }: VaccinesCardProps) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const homeCardTypography = useThemedStyles(makeHomeCardTypography);
  const fadeAnim = useRef(new Animated.Value(0.4)).current;
  const textAlign = isRTL ? ('right' as const) : ('left' as const);
  const writingDirection = isRTL ? ('rtl' as const) : ('ltr' as const);
  const copyAlign = { textAlign, writingDirection };

  useEffect(() => {
    if (loading) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(fadeAnim, { toValue: 0.4, duration: 800, useNativeDriver: true }),
        ]),
      ).start();
    } else {
      fadeAnim.stopAnimation();
      fadeAnim.setValue(1);
    }
  }, [loading, fadeAnim]);

  return (
    <View style={styles.shadowHost} collapsable={false}>
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.85}
    >
      {loading ? (
        <View style={styles.contentContainer}>
          <Animated.View style={[styles.skeletonLine, { width: 40, height: 36, opacity: fadeAnim }]} />
          <Animated.View style={[styles.skeletonLine, { width: '80%', opacity: fadeAnim }]} />
          <Animated.View style={[styles.skeletonLine, { width: '60%', opacity: fadeAnim }]} />
        </View>
      ) : (
        <View style={[styles.contentContainer, styles.shellLtr]}>
          <View
            style={[
              styles.iconTitleBlock,
              { alignItems: isRTL ? 'flex-end' : 'flex-start' },
            ]}
          >
            <CategoryIcon />
            <ShrinkToFitText
              maxFontSize={16}
              minFontSize={12}
              lineHeight={20}
              maxLines={1}
              textAlign={textAlign}
              style={[homeCardTypography.title, styles.cardTitle]}
            >
              {t('home.vaccinesCard.title')}
            </ShrinkToFitText>
          </View>

          <View
            style={[
              styles.vaccineDetails,
              latestVaccine ? null : homeCardTypography.emptyBlockCentered,
            ]}
          >
            {latestVaccine ? (
              <>
                <Text
                  style={[homeCardTypography.subtitle, copyAlign]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {latestVaccine.name}
                </Text>
                <Text style={[homeCardTypography.meta, copyAlign]} numberOfLines={1}>
                  {t('home.vaccinesCard.last')} {formatDate(latestVaccine.date)}
                </Text>
                {latestVaccine.next_date ? (
                  <Text style={[homeCardTypography.meta, copyAlign]} numberOfLines={1}>
                    {t('home.vaccinesCard.next')} {formatDate(latestVaccine.next_date)}
                  </Text>
                ) : null}
              </>
            ) : (
              <Text
                style={[homeCardTypography.note, homeCardTypography.noteCentered]}
                numberOfLines={3}
                ellipsizeMode="tail"
              >
                {t('home.vaccinesCard.empty')}
              </Text>
            )}
          </View>
        </View>
      )}
    </TouchableOpacity>
    </View>
  );
}

const cardShadow = {
  shadowColor: '#2D2D2A',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 20,
  boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.080)',
  elevation: 2,
};

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  shadowHost: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    borderRadius: 20,
    // Light: white surface. Dark: #24282D elevated chip.
    backgroundColor: c.iconChip,
    ...cardShadow,
  },
  card: {
    backgroundColor: c.iconChip,
    borderRadius: 20,
    padding: 16,
    flex: 1,
    minWidth: 0,
    height: '100%',
  },
  contentContainer: {
    width: '100%',
    flex: 1,
    gap: 10,
    minWidth: 0,
  },
  shellLtr: {
    direction: 'ltr',
  },
  iconTitleBlock: {
    width: '100%',
    gap: 10,
    flexShrink: 0,
  },
  cardTitle: {
    width: '100%',
    includeFontPadding: false,
  },
  vaccineDetails: {
    width: '100%',
    gap: 4,
    flexShrink: 1,
    minHeight: 0,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconImage: {
    width: 24,
    height: 24,
  },
  skeletonLine: {
    height: 14,
    backgroundColor: c.border,
    borderRadius: 6,
  },
});
