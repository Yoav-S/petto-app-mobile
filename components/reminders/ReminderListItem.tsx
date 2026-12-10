import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { LIST_CARD_LAST_SHADOW } from '@/constants/layout';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import CardBottomFadeOverlay from '@/components/ui/CardBottomFadeOverlay';
import { headerRowDirection, textAlignStart, textEnd } from '@/utils/rtl';

const CARD_PAD_V = 22;
const STACK_GAP = 10;
const LINE = 20;
/** Description wraps to at most three lines; the card grows with it. */
const DESC_MAX_LINES = 3;
/** Rough chars on one description line when the time or day shares the row. */
const DESC_CHARS_PER_LINE = 32;

function descriptionLineCount(description?: string | null): number {
  const text = description?.trim() ?? '';
  if (!text) return 0;
  return Math.min(DESC_MAX_LINES, Math.max(1, Math.ceil(text.length / DESC_CHARS_PER_LINE)));
}

/** Title + time only. */
export const REMINDER_LIST_CARD_COMPACT_HEIGHT = CARD_PAD_V * 2 + LINE;
/** Title row plus one description line. */
export const REMINDER_LIST_CARD_FULL_HEIGHT = CARD_PAD_V * 2 + LINE + STACK_GAP + LINE;
export const REMINDER_LIST_ITEM_GAP = 4;

export function estimateReminderListItemHeight(options: {
  description?: string | null;
  dayLabel?: string | null;
}): number {
  const secondRowLines = Math.max(descriptionLineCount(options.description), options.dayLabel ? 1 : 0);
  if (secondRowLines === 0) return REMINDER_LIST_CARD_COMPACT_HEIGHT;
  return CARD_PAD_V * 2 + LINE + STACK_GAP + secondRowLines * LINE;
}

interface ReminderListItemProps {
  title: string;
  description?: string | null;
  time: string;
  /** Upcoming / Recent — shown on row 2, right side. */
  dayLabel?: string;
  onPress?: () => void;
  showCompletedBar?: boolean;
  /** 0 (visible) → 1 (faded out) as the row passes the list bottom edge. */
  fadeIntensity?: number;
  last?: boolean;
}

export default function ReminderListItem({
  title,
  description,
  time,
  dayLabel,
  onPress,
  showCompletedBar = false,
  fadeIntensity = 0,
  last = false,
}: ReminderListItemProps) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const hasDescription = Boolean(description?.trim());
  const rowDir = headerRowDirection(isRTL);
  const copyAlign = textAlignStart();
  const metaAlign = { textAlign: textEnd() as 'left' | 'right' };

  return (
    <ListRowPressable
      style={[
        styles.card,
        rowDir,
        !dayLabel && !hasDescription ? styles.cardCompact : null,
        last ? styles.cardLast : null,
      ]}
      onPress={onPress}
      disabled={!onPress}
    >
      {showCompletedBar ? <View style={styles.completedBar} /> : null}
      {/* LTR shell + one reverse — title/desc by the green bar (start); time/day on end. */}
      <View style={[styles.content, styles.shellLtr]}>
        {dayLabel ? (
          /* Upcoming / Recent: row1 title|time, row2 description|day */
          <View style={styles.stack}>
            <View style={[styles.row, rowDir]}>
              <Text style={[styles.title, styles.rowMain, copyAlign]} numberOfLines={1}>
                {title}
              </Text>
              <Text style={[styles.time, metaAlign]} numberOfLines={1}>
                {time}
              </Text>
            </View>
            <View style={[styles.row, styles.rowTop, rowDir]}>
              {hasDescription ? (
                <Text
                  style={[styles.description, styles.rowMain, copyAlign]}
                  numberOfLines={DESC_MAX_LINES}
                >
                  {description}
                </Text>
              ) : (
                <View style={styles.rowMain} />
              )}
              <Text style={[styles.day, metaAlign]} numberOfLines={1}>
                {dayLabel}
              </Text>
            </View>
          </View>
        ) : hasDescription ? (
          /* Today + note: title, then description|time */
          <View style={styles.stack}>
            <Text style={[styles.title, copyAlign]} numberOfLines={1}>
              {title}
            </Text>
            <View style={[styles.row, styles.rowTop, rowDir]}>
              <Text
                style={[styles.description, styles.rowMain, copyAlign]}
                numberOfLines={DESC_MAX_LINES}
              >
                {description}
              </Text>
              <Text style={[styles.time, metaAlign]} numberOfLines={1}>
                {time}
              </Text>
            </View>
          </View>
        ) : (
          /* Today, no note: title|time */
          <View style={[styles.row, rowDir]}>
            <Text style={[styles.title, styles.rowMain, copyAlign]} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.time, metaAlign]} numberOfLines={1}>
              {time}
            </Text>
          </View>
        )}
      </View>

      <CardBottomFadeOverlay intensity={fadeIntensity} />
    </ListRowPressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.surface,
      borderRadius: 24,
      marginBottom: REMINDER_LIST_ITEM_GAP,
      width: '100%',
      maxWidth: '100%',
      alignSelf: 'center',
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 3,
      overflow: 'hidden',
      minHeight: REMINDER_LIST_CARD_FULL_HEIGHT,
    },
    cardCompact: {
      minHeight: REMINDER_LIST_CARD_COMPACT_HEIGHT,
    },
    cardLast: {
      ...LIST_CARD_LAST_SHADOW,
    },
    shellLtr: {
      direction: 'ltr',
    },
    completedBar: {
      width: 4,
      alignSelf: 'stretch',
      borderRadius: 2,
      backgroundColor: c.success,
    },
    content: {
      flex: 1,
      paddingTop: CARD_PAD_V,
      paddingBottom: CARD_PAD_V,
      paddingLeft: 20,
      paddingRight: 20,
      justifyContent: 'center',
    },
    stack: {
      gap: STACK_GAP,
    },
    row: {
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      minHeight: LINE,
    },
    rowTop: {
      alignItems: 'flex-start',
    },
    rowMain: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    description: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
    },
    time: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
      flexShrink: 0,
    },
    day: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      flexShrink: 0,
    },
  });
