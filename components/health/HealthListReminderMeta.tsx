import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { t, currentLocale } from '@/i18n';
import { useLocale } from '@/context/LocaleContext';
import { formatHealthReminderValue } from '@/utils/calendar';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

/** Figma bell footprint ~12×13.3 inside a 16×16 tap area. */
const ICON_BOX = 16;
const ICON_SIZE = 13.33;

interface HealthListReminderMetaProps {
  date?: string | null;
  time?: string | null;
  scale?: number;
  style?: ViewStyle;
}

export default function HealthListReminderMeta({
  date,
  time,
  scale = 1,
  style,
}: HealthListReminderMetaProps) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const { isRTL } = useLocale();
  const hasReminder = Boolean(date || time);
  const value = hasReminder
    ? formatHealthReminderValue(date, time, {
        today: t('common.today'),
        tomorrow: t('journal.reminder_tomorrow'),
        sentSuccessfully: t('journal.reminder_sent_successfully'),
      }, currentLocale)
    : t('journal.no_reminder_for_note');

  const box = ICON_BOX * scale;
  const iconSize = ICON_SIZE * scale;
  const padTop = 1.33 * scale;
  const padLeft = 2 * scale;

  return (
    <View style={[styles.row, headerRowDirection(isRTL), style]}>
      <View
        style={{
          width: box,
          height: box,
          paddingTop: padTop,
          paddingLeft: isRTL ? 0 : padLeft,
          paddingRight: isRTL ? padLeft : 0,
          marginRight: isRTL ? 0 : 4 * scale,
          marginLeft: isRTL ? 4 * scale : 0,
        }}
      >
        <Ionicons name="notifications-outline" size={iconSize} color={colors.secondaryText} />
      </View>
      <Text
        style={[styles.value, textAlignStart(), { fontSize: 14 * scale, lineHeight: 20 * scale }]}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    alignItems: 'center',
    flexShrink: 1,
  },
  value: {
    fontFamily: 'Rubik-Regular',
    color: c.secondaryText,
    flexShrink: 1,
  },
});
