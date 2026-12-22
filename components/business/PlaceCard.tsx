import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { MapPin, Star } from 'lucide-react-native';
import { PLACE_CARD_SHADOW } from '@/constants/layout';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { formatKm, formatRating } from '@/utils/localeFormat';
import { placeCategoryChipLabel } from '@/utils/placeCategoryLabel';
import { placeHoursStatus } from '@/services/placeHours';
import type { BusinessPlace } from '@/services/places';
import { useLocale } from '@/context/LocaleContext';
import { isServiceArea } from '@/utils/locationModel';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

/** Figma image is 335×278 on a 375-wide screen. The card width follows the device; the height keeps this ratio. */
const BUSINESS_IMAGE_RATIO = 335 / 278;

export default function PlaceCard({
  place,
  onPress,
  imageOverlay,
}: {
  place: BusinessPlace;
  onPress: () => void;
  last?: boolean;
  /** Sits on the photo, e.g. the Near You map pill. */
  imageOverlay?: React.ReactNode;
}) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const status = placeHoursStatus(place);
  const categories = place.categories?.length ? place.categories : [place.category];
  const rowDir = headerRowDirection(isRTL);
  const showDistance = place.distance_km != null && !isServiceArea(place);

  return (
    <View style={[styles.placeCard, styles.shellLtr]} collapsable={false}>
    <ListRowPressable style={styles.placePress} onPress={onPress}>
      <View style={styles.cardImageWrap}>
        {place.image ? (
          <Image
            source={{ uri: place.image }}
            style={styles.cardImage}
            contentFit="cover"
            recyclingKey={place.image}
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={styles.cardImagePlaceholder}>
            <Image
              source={require('@/assets/images/business-photo-placeholder.png')}
              style={styles.cardImageIcon}
              contentFit="contain"
            />
          </View>
        )}
        {showDistance ? (
          <View
            style={[styles.distanceSlot, isRTL ? styles.distanceSlotRtl : styles.distanceSlotLtr]}
            pointerEvents="none"
          >
            <View style={[styles.distanceBadge, rowDir, isRTL ? styles.distanceBadgeRtl : null]}>
              {place.image ? (
                <Image
                  source={{ uri: place.image }}
                  style={styles.distanceBlur}
                  contentFit="cover"
                  blurRadius={40}
                />
              ) : null}
              <View style={styles.distanceTint} />
              <MapPin size={24} color="#1F2937" />
              <Text style={styles.distanceText} numberOfLines={1}>
                {formatKm(place.distance_km!)}
              </Text>
            </View>
          </View>
        ) : null}
        {imageOverlay}
      </View>
      <View style={styles.item}>
        <View style={[styles.chipRow, rowDir]}>
          {categories.map((category) => (
            <View key={category} style={styles.categoryChip}>
              <Text style={styles.categoryChipText} numberOfLines={1} ellipsizeMode="clip">
                {placeCategoryChipLabel(category)}
              </Text>
            </View>
          ))}
        </View>
        <View style={[styles.titleRow, rowDir]}>
          <Text
            style={[styles.placeName, textAlignStart()]}
            numberOfLines={1}
          >
            {place.name}
          </Text>
          {typeof place.rating === 'number' ? (
            <View style={[styles.ratingChip, styles.ratingChipLtr]}>
              <Star size={12} color="#F6F7F9" fill="#F6F7F9" />
              <Text style={styles.ratingText}>{formatRating(place.rating)}</Text>
            </View>
          ) : null}
        </View>
        {status ? (
          <View style={[styles.statusRow, rowDir]}>
            <Text style={[styles.statusText, { color: status.color }, textAlignStart()]} numberOfLines={1}>
              {status.label}
            </Text>
            <View style={[styles.statusDot, { backgroundColor: status.color }]} />
            {status.detail ? (
              <Text
                style={[styles.statusDetail, isRTL ? styles.statusDetailRtl : null]}
                numberOfLines={2}
              >
                {status.detail}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={styles.statusRow} />
        )}
      </View>
    </ListRowPressable>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    placeCard: {
      width: '100%',
      alignSelf: 'stretch',
      borderRadius: 24,
      backgroundColor: colors.surface,
      ...PLACE_CARD_SHADOW,
    },
    shellLtr: {
      direction: 'ltr',
    },
    placePress: {
      width: '100%',
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      paddingBottom: 22,
      gap: 16,
    },
    cardImageWrap: {
      width: '100%',
      aspectRatio: BUSINESS_IMAGE_RATIO,
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: colors.background,
    },
    cardImage: {
      ...StyleSheet.absoluteFillObject,
    },
    cardImagePlaceholder: {
      width: '100%',
      height: '100%',
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardImageIcon: {
      width: 42,
      height: 42,
    },
    // Absolute top + physical end — do not put flexDirection:row on this wrapper
    // (that was sending the badge to the bottom-start corner).
    distanceSlot: {
      position: 'absolute',
      top: 16,
      zIndex: 20,
      elevation: 20,
    },
    distanceSlotLtr: {
      right: 16,
    },
    distanceSlotRtl: {
      left: 16,
    },
    distanceBadge: {
      flexGrow: 0,
      flexShrink: 0,
      overflow: 'hidden',
      alignItems: 'center',
      height: 32,
      gap: 4,
      borderRadius: 10,
      paddingTop: 4,
      paddingRight: 10,
      paddingBottom: 4,
      paddingLeft: 8,
      backgroundColor: '#FFFFFF99',
    },
    distanceBadgeRtl: {
      paddingLeft: 10,
      paddingRight: 8,
    },
    distanceBlur: {
      position: 'absolute',
      top: -16,
      right: -16,
      width: 360,
      height: 280,
    },
    distanceTint: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: '#FFFFFF99',
    },
    distanceText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: '#1F2937',
      includeFontPadding: false,
    },
    item: {
      width: '100%',
      minHeight: 76,
      paddingHorizontal: 12,
      gap: 8,
    },
    titleRow: {
      width: '100%',
      minHeight: 26,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    placeName: {
      flex: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 26,
      color: colors.primaryText,
      includeFontPadding: false,
    },
    ratingChip: {
      height: 20,
      alignItems: 'center',
      gap: 4,
      borderRadius: 6,
      backgroundColor: '#004741',
      paddingHorizontal: 6,
    },
    ratingChipLtr: {
      direction: 'ltr',
      flexDirection: 'row',
    },
    ratingText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      color: '#F6F7F9',
      includeFontPadding: false,
    },
    chipRow: {
      minHeight: 16,
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 6,
      rowGap: 6,
    },
    categoryChip: {
      minHeight: 16,
      flexGrow: 0,
      flexShrink: 0,
      justifyContent: 'center',
      borderRadius: 6,
      backgroundColor: colors.background,
      paddingHorizontal: 6,
    },
    categoryChipText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      color: colors.secondaryText,
      includeFontPadding: false,
      ...textAlignStart(),
    },
    statusRow: {
      // Full width + row-reverse packs פתוח · detail on the physical right (iOS + Android).
      // No flexGrow on detail — that was spreading them apart on iOS.
      width: '100%',
      minHeight: 16,
      flexWrap: 'nowrap',
      alignItems: 'center',
      columnGap: 6,
    },
    statusText: {
      flexShrink: 0,
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      includeFontPadding: false,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      flexShrink: 0,
    },
    statusDetail: {
      flexShrink: 1,
      flexGrow: 0,
      minWidth: 0,
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: colors.secondaryText,
      includeFontPadding: false,
    },
    statusDetailRtl: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
  });
}
