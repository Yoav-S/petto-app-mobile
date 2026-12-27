import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { Phone, Star } from 'lucide-react-native';
import { PLACE_CARD_SHADOW } from '@/constants/layout';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { formatRating } from '@/utils/localeFormat';
import { t } from '@/i18n';
import type { BusinessPlace } from '@/services/places';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';
import { openSystemPhones } from '@/services/systemApps';
import { serviceAreaLines } from '@/utils/locationModel';

export function isDogWalker(place: Pick<BusinessPlace, 'category' | 'categories'>): boolean {
  return place.category === 'dog_walker' || Boolean(place.categories?.includes('dog_walker'));
}

export default function WalkerCard({
  place,
  onPress,
}: {
  place: BusinessPlace;
  onPress: () => void;
}) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const rowDir = headerRowDirection(isRTL);
  const coverage = serviceAreaLines(place);
  const phones = (place.phone ?? []).map((phone) => phone.trim()).filter(Boolean);
  const areas = coverage?.districts.length
    ? coverage.districts.join(', ')
    : coverage?.city || place.city;

  return (
    <View style={[styles.card, styles.shellLtr]} collapsable={false}>
      <ListRowPressable style={styles.press} onPress={onPress}>
        <View style={[styles.row, rowDir]}>
          {place.image ? (
            <Image source={{ uri: place.image }} style={styles.photo} contentFit="cover" recyclingKey={place.image} cachePolicy="memory-disk" />
          ) : (
            <View style={styles.photoFallback}>
              <Image source={require('@/assets/images/business-photo-placeholder.png')} style={styles.photoIcon} contentFit="contain" />
            </View>
          )}
          <View style={styles.copy}>
            <View style={[styles.nameRow, rowDir]}>
              <Text style={[styles.name, textAlignStart()]} numberOfLines={1}>
                {place.name}
              </Text>
              {typeof place.rating === 'number' ? (
                <View style={[styles.ratingChip, styles.ratingChipLtr]}>
                  <Star size={12} color="#F6F7F9" fill="#F6F7F9" />
                  <Text style={styles.ratingText}>{formatRating(place.rating)}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.meta, textAlignStart()]} numberOfLines={2}>
              {areas ? `${t('business.walker_covers')} ${areas}` : t('home.category_dog_walkers')}
            </Text>
          </View>
        </View>
      </ListRowPressable>
      {phones.length ? (
        <TouchableOpacity
          style={[styles.call, rowDir]}
          onPress={() => {
            void openSystemPhones(phones);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('business.call')}
        >
          <Phone size={16} color="#F6F7F9" />
          <Text style={styles.callLabel}>{t('business.call_walker')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      width: '100%',
      borderRadius: 24,
      backgroundColor: colors.surface,
      padding: 14,
      gap: 12,
      ...PLACE_CARD_SHADOW,
    },
    shellLtr: {
      direction: 'ltr',
    },
    press: {
      width: '100%',
    },
    row: {
      alignItems: 'center',
      gap: 12,
    },
    photo: {
      width: 72,
      height: 72,
      borderRadius: 20,
      backgroundColor: colors.background,
    },
    photoFallback: {
      width: 72,
      height: 72,
      borderRadius: 20,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoIcon: {
      width: 28,
      height: 28,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },
    nameRow: {
      alignItems: 'center',
      gap: 8,
    },
    name: {
      flex: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: colors.primaryText,
    },
    ratingChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderRadius: 10,
      paddingHorizontal: 8,
      height: 24,
      backgroundColor: '#1F2937',
    },
    ratingChipLtr: {
      direction: 'ltr',
    },
    ratingText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: '#F6F7F9',
    },
    meta: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: colors.secondaryText,
    },
    call: {
      height: 44,
      borderRadius: 16,
      backgroundColor: '#0B3D38',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    callLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 15,
      lineHeight: 20,
      color: '#F6F7F9',
    },
  });
}
