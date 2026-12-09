import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { makeHomeCardTypography } from '@/components/home/homeCardTypography';
import { homeCategoryIconBg, HOME_CATEGORY_ICONS } from '@/components/home/categoryIcons';
import { t } from '@/i18n';
import { formatLocaleClock, formatUpcomingCount } from '@/utils/localeFormat';
import ShrinkToFitText from '@/components/ui/ShrinkToFitText';
import { chevronForwardIcon } from '@/utils/rtl';

interface RemindersCardProps {
  nextReminder: {
    title: string;
    scheduled_at: string;
    status: 'today' | 'scheduled' | 'missed' | 'completed';
  } | null;
  upcomingCount: number;
  allDoneToday?: boolean;
  loading: boolean;
  onPress: () => void;
}

function CategoryIcon() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <View style={[styles.iconContainer, { backgroundColor: homeCategoryIconBg(colors).reminders }]}>
      <Image source={HOME_CATEGORY_ICONS.reminders} style={styles.iconImage} contentFit="contain" />
    </View>
  );
}

export default function RemindersCard({
  nextReminder,
  upcomingCount,
  allDoneToday = false,
  loading,
  onPress,
}: RemindersCardProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const homeCardTypography = useThemedStyles(makeHomeCardTypography);
  const fadeAnim = useRef(new Animated.Value(0.4)).current;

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

  const formatTime = (isoString: string) => {
    return formatLocaleClock(new Date(isoString));
  };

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
        <View style={styles.contentContainer}>
          <View style={styles.iconTitleBlock}>
            <CategoryIcon />
            <ShrinkToFitText
              maxFontSize={16}
              minFontSize={12}
              lineHeight={20}
              maxLines={1}
              style={[homeCardTypography.title, styles.cardTitle]}
            >
              {t('home.remindersCard.title')}
            </ShrinkToFitText>
          </View>

          <View
            style={[
              styles.reminderDetails,
              nextReminder ? null : homeCardTypography.emptyBlockCentered,
            ]}
          >
            {nextReminder ? (
              <>
                <Text style={homeCardTypography.subtitle} numberOfLines={1} ellipsizeMode="tail">
                  {nextReminder.title}
                </Text>
                <Text style={homeCardTypography.meta} numberOfLines={1}>
                  {formatTime(nextReminder.scheduled_at)}
                </Text>
              </>
            ) : (
              <Text
                style={[homeCardTypography.note, homeCardTypography.noteCentered]}
                numberOfLines={3}
                ellipsizeMode="clip"
                textBreakStrategy="simple"
                android_hyphenationFrequency="none"
              >
                {allDoneToday
                  ? t('home.remindersCard.allDone')
                  : t('home.remindersCard.empty')}
              </Text>
            )}
          </View>

          {upcomingCount > 0 ? (
            <View style={styles.footer}>
              <Text style={styles.upcoming} numberOfLines={1}>
                {formatUpcomingCount(upcomingCount)}
              </Text>
              <Ionicons name={chevronForwardIcon()} size={16} color={colors.secondaryText} />
            </View>
          ) : null}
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
  iconTitleBlock: {
    width: '100%',
    gap: 10,
    flexShrink: 0,
  },
  cardTitle: {
    width: '100%',
    includeFontPadding: false,
  },
  reminderDetails: {
    width: '100%',
    gap: 4,
    flexShrink: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  footer: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexShrink: 0,
  },
  upcoming: {
    flex: 1,
    fontFamily: 'Rubik-Medium',
    fontSize: 12,
    lineHeight: 16,
    color: c.secondaryText,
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
