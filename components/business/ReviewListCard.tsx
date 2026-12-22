import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Star } from 'lucide-react-native';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import type { PlaceReview } from '@/services/places';
import { postedLabel } from '@/utils/reviewPosted';
import { formatRating } from '@/utils/localeFormat';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export { postedLabel };

const PREVIEW_LINES = 5;
/** Avatar 42 + gap 16 — indent body/date past the avatar column. */
const AVATAR_INDENT = 58;

interface ReviewListCardProps {
  review: PlaceReview;
  onPress?: () => void;
  onMenuPress?: () => void;
  /** Full comment, used on the single review screen. */
  expanded?: boolean;
}

export default function ReviewListCard({
  review,
  onPress,
  onMenuPress,
  expanded = false,
}: ReviewListCardProps) {
  const { isRTL } = useLocale();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const body = review.comment?.trim() ?? '';
  const copyAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);
  const indent = isRTL
    ? { marginRight: AVATAR_INDENT, marginLeft: 0 }
    : { marginLeft: AVATAR_INDENT, marginRight: 0 };

  return (
    <Pressable
      style={[styles.card, styles.shellLtr]}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {/* LTR shell + one reverse — avatar/name on start, ⋮ on end. */}
      <View style={[styles.top, rowDir]}>
        {review.author_photo ? (
          <Image source={{ uri: review.author_photo }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={styles.avatar} />
        )}
        <View style={[styles.identity, rowDir]}>
          <View style={styles.person}>
            <Text style={[styles.name, copyAlign]} numberOfLines={1}>
              {review.author_name || t('business.pet_parent')}
            </Text>
            <View style={[styles.rating, { direction: 'ltr' }, isRTL ? styles.alignStartRtl : null]}>
              <Star size={12} color={colors.primaryText} fill={colors.primaryText} />
              <Text style={styles.ratingText}>{formatRating(review.rating)}</Text>
            </View>
          </View>
          {onMenuPress ? (
            <Pressable
              style={styles.menuButton}
              onPress={onMenuPress}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('business.review_actions')}
            >
              <Ionicons name="ellipsis-horizontal" size={24} color={colors.primaryText} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {body ? (
        <Text
          style={[styles.body, copyAlign, indent]}
          numberOfLines={expanded ? undefined : PREVIEW_LINES}
          ellipsizeMode="tail"
        >
          {body}
        </Text>
      ) : null}
      <Text style={[styles.date, copyAlign, indent]}>{postedLabel(review.created_at)}</Text>
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      paddingHorizontal: 20,
      gap: 10,
    },
    shellLtr: {
      direction: 'ltr',
    },
    top: {
      alignItems: 'center',
      gap: 16,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 10,
      backgroundColor: c.border,
    },
    identity: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    person: {
      flex: 1,
      gap: 2,
    },
    name: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    rating: {
      height: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
    },
    alignStartRtl: {
      alignSelf: 'flex-end',
    },
    ratingText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      textAlign: 'center',
      color: c.primaryText,
    },
    menuButton: {
      width: 24,
      height: 24,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    body: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
    },
    date: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
  });
