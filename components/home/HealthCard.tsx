import { makeHomeCardTypography } from '@/components/home/homeCardTypography';
import { homeCategoryIconBg, HOME_CATEGORY_ICONS } from '@/components/home/categoryIcons';
import JournalWrapDescription from '@/components/home/JournalWrapDescription';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { t } from '@/i18n';
import HealthReminderLine from '@/components/health/HealthReminderLine';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useHomePanelLayout } from '@/hooks/useHomePanelLayout';
import { type ThemeColors } from '@/constants/theme';
import ShrinkToFitText from '@/components/ui/ShrinkToFitText';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection } from '@/utils/rtl';

/** Figma journal card: 335×118, padding 16, inner gap 10. */
const JOURNAL_CARD = {
  padding: 16,
  radius: 20,
  innerGap: 10,
  icon: 36,
} as const;

interface HealthCardProps {
  latestRecord: {
    type: string;
    description?: string;
    date: string;
    reminder_date?: string;
    reminder_time?: string;
  } | null;
  allDoneToday?: boolean;
  loading: boolean;
  onPress: () => void;
}

function CategoryIcon() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <View style={[styles.iconContainer, { backgroundColor: homeCategoryIconBg(colors).health }]}>
      <Image source={HOME_CATEGORY_ICONS.health} style={styles.iconImage} contentFit="contain" />
    </View>
  );
}

export default function HealthCard({ latestRecord, allDoneToday = false, loading, onPress }: HealthCardProps) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const homeCardTypography = useThemedStyles(makeHomeCardTypography);
  const fadeAnim = useRef(new Animated.Value(0.4)).current;
  const { secondLineInset, fabTop, fabSize } = useHomePanelLayout();
  const textAlign = isRTL ? ('right' as const) : ('left' as const);
  const writingDirection = isRTL ? ('rtl' as const) : ('ltr' as const);
  const copyAlign = { textAlign, writingDirection };
  const rowDir = headerRowDirection(isRTL);
  // Physical LTR row — swap children for HE so icon shares the start edge (no row-reverse double flip).
  const rowStyle = [styles.inner, styles.shellLtr, { flexDirection: 'row' as const }];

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

  const skeletonIcon = (
    <Animated.View style={[styles.skeletonIcon, { opacity: fadeAnim }]} />
  );
  const skeletonCopy = (
    <View style={styles.skeletonContent}>
      <Animated.View style={[styles.skeletonLine, { width: '70%', opacity: fadeAnim }]} />
      <Animated.View style={[styles.skeletonLine, { width: '90%', opacity: fadeAnim }]} />
      <Animated.View style={[styles.skeletonLine, { width: '60%', opacity: fadeAnim }]} />
    </View>
  );

  const column = (
    <View style={styles.column}>
      <View style={[styles.headerRow, rowDir]}>
        <ShrinkToFitText
          maxFontSize={16}
          minFontSize={12}
          lineHeight={20}
          maxLines={1}
          textAlign={textAlign}
          style={[homeCardTypography.title, styles.headerTitle]}
        >
          {t('home.journalCard.title')}
        </ShrinkToFitText>
        {latestRecord?.reminder_date || latestRecord?.reminder_time ? (
          <View style={[styles.dateMeta, rowDir]}>
            <Ionicons name="notifications-outline" size={14} color={colors.secondaryText} />
            <HealthReminderLine
              date={latestRecord.reminder_date}
              time={latestRecord.reminder_time}
              style={[styles.reminderLine, copyAlign]}
              showLabel={false}
              compact
              homeCard
            />
          </View>
        ) : null}
      </View>

      <View style={[styles.body, latestRecord ? null : styles.bodyEmpty]}>
        {latestRecord ? (
          <>
            <Text style={[styles.recordTitle, copyAlign]} numberOfLines={1} ellipsizeMode="tail">
              {latestRecord.type}
            </Text>
            {latestRecord.description ? (
              <JournalWrapDescription
                text={latestRecord.description}
                secondLineInset={secondLineInset}
                fabSize={fabSize}
                fabTop={fabTop}
                style={homeCardTypography.note}
              />
            ) : null}
          </>
        ) : (
          <Text
            style={[homeCardTypography.note, homeCardTypography.noteCentered]}
            numberOfLines={2}
            ellipsizeMode="clip"
            textBreakStrategy="simple"
            android_hyphenationFrequency="none"
          >
            {allDoneToday ? t('home.journalCard.allDone') : t('home.journalCard.empty')}
          </Text>
        )}
      </View>
    </View>
  );

  return (
    <View style={styles.shadowHost} collapsable={false}>
      <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
        {loading ? (
          <View style={rowStyle}>
            {isRTL ? (
              <>
                {skeletonCopy}
                {skeletonIcon}
              </>
            ) : (
              <>
                {skeletonIcon}
                {skeletonCopy}
              </>
            )}
          </View>
        ) : (
          <View style={rowStyle}>
            {isRTL ? (
              <>
                {column}
                <CategoryIcon />
              </>
            ) : (
              <>
                <CategoryIcon />
                {column}
              </>
            )}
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

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    shadowHost: {
      flex: 1,
      width: '100%',
      height: '100%',
      borderRadius: JOURNAL_CARD.radius,
      // Light: white surface. Dark: #24282D elevated chip.
      backgroundColor: c.iconChip,
      ...cardShadow,
    },
    card: {
      flex: 1,
      height: '100%',
      backgroundColor: c.iconChip,
      borderRadius: JOURNAL_CARD.radius,
      padding: JOURNAL_CARD.padding,
      width: '100%',
    },
    inner: {
      flex: 1,
      alignItems: 'flex-start',
      gap: JOURNAL_CARD.innerGap,
      minHeight: 0,
    },
    column: {
      flex: 1,
      minWidth: 0,
      gap: 10,
    },
    shellLtr: {
      direction: 'ltr',
    },
    headerRow: {
      minHeight: 20,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      flexShrink: 0,
    },
    headerTitle: {
      flex: 1,
      minWidth: 0,
      includeFontPadding: false,
    },
    dateMeta: {
      alignItems: 'center',
      gap: 4,
      flexShrink: 0,
      maxWidth: '42%',
    },
    body: {
      width: '100%',
      gap: 4,
      flexShrink: 1,
      minHeight: 0,
    },
    bodyEmpty: {
      justifyContent: 'center',
      alignItems: 'center',
    },
    recordTitle: {
      width: '100%',
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
      flexShrink: 0,
    },
    iconContainer: {
      width: JOURNAL_CARD.icon,
      height: JOURNAL_CARD.icon,
      borderRadius: 10,
      padding: 4,
      justifyContent: 'center',
      alignItems: 'center',
      flexShrink: 0,
    },
    iconImage: {
      width: 24,
      height: 24,
    },
    skeletonIcon: {
      width: JOURNAL_CARD.icon,
      height: JOURNAL_CARD.icon,
      borderRadius: 10,
      backgroundColor: c.border,
    },
    skeletonContent: {
      flex: 1,
      gap: 8,
    },
    skeletonLine: {
      height: 14,
      backgroundColor: c.border,
      borderRadius: 6,
    },
    reminderLine: {
      flexShrink: 1,
    },
  });
