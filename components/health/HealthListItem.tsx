import React from 'react';
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LIST_CARD_LAST_SHADOW } from '@/constants/layout';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import CardBottomFadeOverlay from '@/components/ui/CardBottomFadeOverlay';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { t } from '@/i18n';
import { formatHealthDateMeta, truncatePreviewText } from '@/utils/calendar';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export const HEALTH_LIST_CARD_WIDTH = '100%';
export const HEALTH_LIST_ITEM_GAP = 4;

const TITLE_CHARS = 20;
const CARD_PAD_V = 22;
const CARD_PAD_H = 20;
/** Space between the title, description, and meta. */
const STACK_GAP = 10;
const TITLE_LINE = 20;
const SUBTITLE_LINE = 20;
const META_LINE = 16;
/** Description wraps to at most three lines; the card grows with it. */
const SUBTITLE_MAX_LINES = 3;
/** Rough chars that fit on one description line at 14/20 inside a full-width card. */
const SUBTITLE_CHARS_PER_LINE = 46;

/** Title + meta + padding (no description). */
export const HEALTH_LIST_CARD_COMPACT_HEIGHT =
  CARD_PAD_V * 2 + TITLE_LINE + STACK_GAP + META_LINE;
/** Title + one description line + meta + padding. */
export const HEALTH_LIST_CARD_FULL_HEIGHT =
  CARD_PAD_V * 2 + TITLE_LINE + STACK_GAP + SUBTITLE_LINE + STACK_GAP + META_LINE;
/** @deprecated Use HEALTH_LIST_CARD_FULL_HEIGHT or estimate per row. */
export const HEALTH_LIST_CARD_HEIGHT = HEALTH_LIST_CARD_FULL_HEIGHT;

export function estimateHealthListItemHeight(description?: string | null): number {
  const text = description?.trim() ?? '';
  if (!text) return HEALTH_LIST_CARD_COMPACT_HEIGHT;
  const lines = Math.min(
    SUBTITLE_MAX_LINES,
    Math.max(1, Math.ceil(text.length / SUBTITLE_CHARS_PER_LINE)),
  );
  return HEALTH_LIST_CARD_FULL_HEIGHT + (lines - 1) * SUBTITLE_LINE;
}

interface HealthListItemProps {
  title: string;
  subtitle: string;
  metaAt?: string | null;
  metaKind?: 'created' | 'resolved';
  hasReminder?: boolean;
  fadeIntensity?: number;
  last?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onReminderPress?: () => void;
}

export default function HealthListItem({
  title,
  subtitle,
  metaAt,
  metaKind = 'created',
  hasReminder = false,
  fadeIntensity = 0,
  last = false,
  onPress,
  onLongPress,
  onReminderPress,
}: HealthListItemProps) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const rowDir = headerRowDirection(isRTL);
  const copyAlign = textAlignStart();

  const displayTitle = truncatePreviewText(title, TITLE_CHARS);
  const displaySubtitle = subtitle?.trim() ?? '';
  const hasSubtitle = Boolean(displaySubtitle);

  const metaPrefix =
    metaKind === 'resolved' ? t('journal.resolved_prefix') : t('journal.created_prefix');
  const metaLabel = formatHealthDateMeta(metaAt, {
    today: t('common.today'),
    yesterday: t('journal.created_yesterday'),
    prefix: metaPrefix,
    monthStyle: metaKind === 'resolved' ? 'short' : 'numeric',
  });

  return (
    <ListRowPressable
      style={[styles.card, styles.shellLtr, last ? styles.cardLast : null]}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress}
    >
      {/* LTR shell + one reverse — title/copy on start; bell on end (both platforms). */}
      <View style={styles.body}>
        <View style={[styles.titleRow, rowDir]}>
          <Text
            style={[styles.title, styles.rowMain, copyAlign]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {displayTitle}
          </Text>
          {hasReminder ? (
            <ListRowPressable
              onPress={onReminderPress}
              hitSlop={8}
              disabled={!onReminderPress}
              style={styles.reminderIconBtn}
            >
              <Ionicons name="notifications-outline" size={16} color={colors.secondaryText} />
            </ListRowPressable>
          ) : (
            <View style={styles.reminderSpacer} />
          )}
        </View>

        {hasSubtitle ? (
          <Text
            style={[styles.subtitle, copyAlign]}
            numberOfLines={SUBTITLE_MAX_LINES}
            ellipsizeMode="tail"
          >
            {displaySubtitle}
          </Text>
        ) : null}

        {metaLabel ? (
          <Text style={[styles.meta, copyAlign]} numberOfLines={1} ellipsizeMode="tail">
            {metaLabel}
          </Text>
        ) : null}
      </View>

      <CardBottomFadeOverlay intensity={fadeIntensity} />
    </ListRowPressable>
  );
}

/** Description shown in the topics list — wraps to three lines, no char cap. */
export function healthRecordSubtitle(description?: string | null): string {
  return description?.trim() ?? '';
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      width: '100%',
      alignSelf: 'center',
      backgroundColor: c.surface,
      overflow: 'hidden',
      borderRadius: 24,
      marginBottom: HEALTH_LIST_ITEM_GAP,
      paddingTop: CARD_PAD_V,
      paddingBottom: CARD_PAD_V,
      paddingLeft: CARD_PAD_H,
      paddingRight: CARD_PAD_H,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 3,
    },
    shellLtr: {
      direction: 'ltr',
    },
    cardLast: {
      ...LIST_CARD_LAST_SHADOW,
    },
    body: {
      width: '100%',
      gap: STACK_GAP,
    },
    titleRow: {
      width: '100%',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: TITLE_LINE,
    },
    rowMain: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: TITLE_LINE,
      color: c.primaryText,
    },
    reminderIconBtn: {
      flexShrink: 0,
    },
    reminderSpacer: {
      width: 16,
      flexShrink: 0,
    },
    subtitle: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: SUBTITLE_LINE,
      color: c.primaryText,
      width: '100%',
    },
    meta: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: META_LINE,
      color: c.secondaryText,
      width: '100%',
    },
  });
