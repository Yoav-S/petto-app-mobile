import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Phone, Send } from 'lucide-react-native';
import { type ThemeColors } from '@/constants/theme';
import { useLocale } from '@/context/LocaleContext';
import { useThemedStyles } from '@/context/ThemeContext';
import { t } from '@/i18n';
import { placeHoursStatus } from '@/services/placeHours';
import {
  getPlace,
  readPlaceDetail,
  trackPlaceEvent,
  type BusinessPlace,
  type BusinessPlaceDetail,
} from '@/services/places';
import { openSystemDirections, openSystemPhones } from '@/services/systemApps';
import { formatKm } from '@/utils/localeFormat';
import { isServiceArea } from '@/utils/locationModel';
import { placeCategoryChipLabel } from '@/utils/placeCategoryLabel';
import { headerRowDirection, textAlignStart, textEnd } from '@/utils/rtl';

const CARD_HEIGHT = 132;
const IMAGE_WIDTH = 124;

function addressLine(place: BusinessPlace): string {
  const line = place.address?.trim() ?? '';
  const town = place.city?.trim() ?? '';
  if (town && line && !line.toLowerCase().includes(town.toLowerCase())) return `${line}, ${town}`;
  return line || town;
}

function phonesOf(detail: BusinessPlaceDetail | null, locationId: string | null | undefined): string[] {
  if (!detail) return [];
  const branch = locationId ? detail.locations?.find((item) => item.id === locationId) : null;
  const branchPhones = branch?.call_phone?.length ? branch.call_phone : branch?.phone;
  const phones = branchPhones?.length ? branchPhones : detail.phone;
  return (phones ?? []).map((phone) => phone.trim()).filter(Boolean);
}

export default function MapPlacePreviewCard({
  place,
  onPress,
}: {
  place: BusinessPlace;
  onPress: () => void;
}) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const rowDir = headerRowDirection(isRTL);
  const copyAlign = textAlignStart();
  const status = placeHoursStatus(place);
  const categories = place.categories?.length ? place.categories : [place.category];
  const address = addressLine(place);
  const [detail, setDetail] = useState<BusinessPlaceDetail | null>(() => readPlaceDetail(place.id));

  useEffect(() => {
    const cached = readPlaceDetail(place.id);
    if (cached) {
      setDetail(cached);
      return;
    }
    let live = true;
    void getPlace(place.id)
      .then((next) => {
        if (live) setDetail(next);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [place.id]);

  const phones = phonesOf(detail, place.location_id);
  const canDirect = place.latitude != null && place.longitude != null;
  const statusNote = place.some_services_closed ? t('home.some_services_closed') : status?.detail;
  const showDistance = place.distance_km != null && !isServiceArea(place);

  const call = () => {
    if (!phones.length) return;
    if (place.location_id) trackPlaceEvent(place.id, place.location_id, 'call');
    void openSystemPhones(phones);
  };

  const direct = () => {
    if (!canDirect) return;
    if (place.location_id) trackPlaceEvent(place.id, place.location_id, 'directions');
    void openSystemDirections({
      address: place.address,
      city: place.city,
      location:
        place.latitude != null && place.longitude != null
          ? { coordinates: [place.longitude, place.latitude] }
          : null,
    });
  };

  return (
    <Pressable style={[styles.card, rowDir]} onPress={onPress} accessibilityRole="button">
      <View style={styles.imageWrap}>
        {place.image ? (
          <Image
            source={{ uri: place.image }}
            style={styles.image}
            contentFit="cover"
            recyclingKey={place.image}
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Image
              source={require('@/assets/images/business-photo-placeholder.png')}
              style={styles.imageIcon}
              contentFit="contain"
            />
          </View>
        )}
      </View>
      <View style={styles.content}>
        <View style={styles.copy}>
          <View style={[styles.nameRow, rowDir]}>
            <Text style={[styles.name, copyAlign]} numberOfLines={1}>
              {place.name}
            </Text>
            {showDistance ? (
              <Text style={[styles.distance, { textAlign: textEnd() }]} numberOfLines={1}>
                {formatKm(place.distance_km!)}
              </Text>
            ) : null}
          </View>
          <View style={[styles.services, rowDir]}>
            {categories.map((category) => (
              <View key={category} style={styles.chip}>
                <Text style={[styles.chipText, copyAlign]} numberOfLines={1}>
                  {placeCategoryChipLabel(category)}
                </Text>
              </View>
            ))}
          </View>
          {status ? (
            <View style={[styles.statusRow, rowDir]}>
              <Text style={[styles.status, copyAlign, { color: status.color }]} numberOfLines={1}>
                {status.label}
              </Text>
              <View style={[styles.statusDot, { backgroundColor: status.color }]} />
              {statusNote ? (
                <Text style={[styles.statusDetail, copyAlign]} numberOfLines={1}>
                  {statusNote}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.statusRow} />
          )}
          {address ? (
            <Text style={[styles.address, copyAlign]} numberOfLines={1}>
              {address}
            </Text>
          ) : null}
        </View>
        <View style={[styles.actions, rowDir]}>
          {phones.length ? (
            <Pressable
              style={styles.phoneButton}
              onPress={(event) => {
                event.stopPropagation?.();
                call();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('business.call')}
            >
              <Phone size={12} color="#F6F7F9" />
            </Pressable>
          ) : null}
          {canDirect ? (
            <Pressable
              style={styles.directionButton}
              onPress={(event) => {
                event.stopPropagation?.();
                direct();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('business.directions')}
            >
              <Send size={14} color="#1F2937" />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      width: '100%',
      height: CARD_HEIGHT,
      borderRadius: 12,
      overflow: 'hidden',
      backgroundColor: '#FFFFFF',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
      elevation: 8,
    },
    imageWrap: {
      width: IMAGE_WIDTH,
      height: CARD_HEIGHT,
      backgroundColor: c.background,
    },
    image: {
      width: IMAGE_WIDTH,
      height: CARD_HEIGHT,
    },
    imagePlaceholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.background,
    },
    imageIcon: {
      width: 42,
      height: 42,
    },
    content: {
      flex: 1,
      height: CARD_HEIGHT,
      padding: 3,
      gap: 8,
      justifyContent: 'center',
      backgroundColor: '#FFFFFF',
    },
    copy: {
      gap: 6,
      paddingHorizontal: 8,
    },
    nameRow: {
      minHeight: 20,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    name: {
      flex: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: '#1F2937',
      includeFontPadding: false,
    },
    distance: {
      flexShrink: 0,
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: '#1F2937',
      includeFontPadding: false,
    },
    services: {
      minHeight: 16,
      alignItems: 'center',
      gap: 6,
      overflow: 'hidden',
    },
    chip: {
      height: 16,
      justifyContent: 'center',
      borderRadius: 6,
      backgroundColor: '#F6F7F9',
      paddingHorizontal: 6,
    },
    chipText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      color: c.secondaryText,
      includeFontPadding: false,
    },
    statusRow: {
      minHeight: 16,
      alignItems: 'center',
      gap: 6,
    },
    status: {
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
      flex: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
      includeFontPadding: false,
    },
    actions: {
      minHeight: 22,
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 8,
    },
    phoneButton: {
      width: 56,
      height: 22,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#004741',
    },
    directionButton: {
      width: 58,
      height: 22,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#F6F7F9',
    },
    address: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: '#1F2937',
      includeFontPadding: false,
    },
  });
}
