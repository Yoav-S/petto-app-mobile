import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Images, MapPin } from 'lucide-react-native';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import { headerRowDirection, ltrLock, stretchTextStart } from '@/utils/rtl';
import {
  formatLostFoundPosted,
  formatLostFoundSeenChip,
  lostFoundTitle,
} from '@/utils/lostFoundFormat';
import type { LostFoundReport } from '@/services/lostFound';

const FOUND_BADGE = '#1EC876';

export default function LostFoundCard({
  report,
  onPress,
}: {
  report: LostFoundReport;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const photo = report.photos[0];
  const seen = formatLostFoundSeenChip(report.kind, report.seen_at);
  const posted = formatLostFoundPosted(report.created_at);
  const title = lostFoundTitle(report);
  const lost = report.kind === 'lost';

  return (
    <Pressable style={[styles.card, ltrLock()]} onPress={onPress}>
      <View style={styles.photoWrap}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.photoEmpty]} />
        )}
        <View
          style={[
            styles.kind,
            lost ? styles.kindLost : styles.kindFound,
            isRTL ? styles.kindRtl : styles.kindLtr,
          ]}
        >
          <Text style={styles.kindText}>{t(`lostFound.filter_${report.kind}`)}</Text>
        </View>
        {report.photos.length > 0 ? (
          <View style={[styles.count, isRTL ? styles.countRtl : styles.countLtr]}>
            <View style={[styles.countRow, headerRowDirection(isRTL)]}>
              <Images size={16} color="#FFFFFF" />
              <Text style={styles.countText}>{report.photos.length}</Text>
            </View>
          </View>
        ) : null}
        {seen ? (
          <View style={[styles.seen, isRTL ? styles.seenRtl : styles.seenLtr]}>
            <Text style={styles.seenText}>{seen}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        {posted ? <Text style={[styles.posted, stretchTextStart()]}>{posted}</Text> : null}
        <Text style={[styles.title, stretchTextStart()]} numberOfLines={2}>
          {title}
        </Text>
        {report.description ? (
          <Text style={[styles.description, stretchTextStart()]} numberOfLines={2}>
            {report.description}
          </Text>
        ) : null}
        {report.place_label ? (
          <View style={[styles.placeRow, headerRowDirection(isRTL)]}>
            <MapPin size={16} color={colors.primaryText} />
            <Text style={[styles.place, { textAlign: isRTL ? 'right' : 'left' }]} numberOfLines={1}>
              {report.place_label}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.surface,
      borderRadius: 24,
      overflow: 'hidden',
      paddingBottom: 24,
      gap: 16,
    },
    photoWrap: {
      height: 272,
      width: '100%',
      overflow: 'hidden',
    },
    photo: { width: '100%', height: '100%' },
    photoEmpty: { backgroundColor: c.panel },
    kind: {
      position: 'absolute',
      top: 16,
      padding: 6,
      borderRadius: 8,
    },
    kindLtr: { left: 20 },
    kindRtl: { right: 20 },
    kindLost: { backgroundColor: '#EF4444' },
    kindFound: { backgroundColor: FOUND_BADGE },
    kindText: {
      color: '#FFFFFF',
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
    },
    count: {
      position: 'absolute',
      bottom: 16,
      backgroundColor: 'rgba(31, 41, 55, 0.5)',
      borderRadius: 8,
      padding: 6,
    },
    countLtr: { right: 20 },
    countRtl: { left: 20 },
    countRow: { alignItems: 'center', gap: 6 },
    countText: {
      color: '#FFFFFF',
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
    },
    seen: {
      position: 'absolute',
      top: 228,
      backgroundColor: 'rgba(31, 41, 55, 0.5)',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    seenLtr: { left: 20 },
    seenRtl: { right: 20 },
    seenText: {
      color: '#FFFFFF',
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
    },
    body: { paddingHorizontal: 20, gap: 8 },
    posted: {
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
    },
    title: {
      color: c.primaryText,
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
    },
    description: {
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
    },
    placeRow: { alignItems: 'center', gap: 8 },
    place: {
      flex: 1,
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
    },
  });
