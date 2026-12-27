import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MapPin, Phone } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale, useT } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import LostFoundMapPreview from '@/components/lost-found/LostFoundMapPreview';
import StartLabel from '@/components/ui/StartLabel';
import {
  deleteLostFound,
  getLostFound,
  setLostFoundStatus,
  type LostFoundReport,
} from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { headerRowDirection, ltrLock, stretchTextStart } from '@/utils/rtl';
import {
  formatLostFoundPosted,
  formatLostFoundSeenChip,
  formatLostFoundWhen,
  lostFoundTitle,
} from '@/utils/lostFoundFormat';
import { useRouter } from 'expo-router';

export default function LostFoundDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [report, setReport] = useState<LostFoundReport | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      void getLostFound(id)
        .then((row) => {
          setReport(row);
          setPhotoIndex(0);
          setError('');
        })
        .catch((err) => setError(getErrorMessage(err)));
    }, [id]),
  );

  async function resolve() {
    if (!report || pending) return;
    setPending(true);
    try {
      setReport(await setLostFoundStatus(report.id, report.status === 'resolved' ? 'open' : 'resolved'));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!report || pending) return;
    setPending(true);
    try {
      await deleteLostFound(report.id);
      router.back();
    } catch (err) {
      setError(getErrorMessage(err));
      setPending(false);
    }
  }

  const title = report ? lostFoundTitle(report) : t('lostFound.title');
  const photo = report?.photos[photoIndex] ?? report?.photos[0];
  const lost = report?.kind === 'lost';

  return (
    <View style={[styles.screen, ltrLock()]}>
      <SettingsHeader title={title} rounded />
      {!report ? (
        error ? (
          <Text style={[styles.error, stretchTextStart()]}>{error}</Text>
        ) : (
          <ActivityIndicator style={styles.loader} color={colors.brand} />
        )
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.body, { paddingBottom: 32 + insets.bottom }]}
        >
          <View style={styles.hero}>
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
            {report.photos.length > 1 ? (
              <View style={[styles.dots, headerRowDirection(isRTL)]}>
                {report.photos.map((uri, index) => (
                  <Pressable
                    key={uri}
                    onPress={() => setPhotoIndex(index)}
                    style={[styles.dot, index === photoIndex ? styles.dotActive : null]}
                  />
                ))}
              </View>
            ) : null}
          </View>

          <Text style={[styles.posted, stretchTextStart()]}>{formatLostFoundPosted(report.created_at)}</Text>
          <Text style={[styles.title, stretchTextStart()]}>{title}</Text>
          {report.status === 'resolved' ? (
            <Text style={[styles.resolved, stretchTextStart()]}>{t('lostFound.resolved')}</Text>
          ) : null}
          <Text style={[styles.text, stretchTextStart()]}>{report.description}</Text>

          <View style={styles.card}>
            <StartLabel style={styles.cardTitle}>
              {report.kind === 'lost' ? t('lostFound.last_seen') : t('lostFound.found_at')}
            </StartLabel>
            {report.latitude != null && report.longitude != null ? (
              <LostFoundMapPreview latitude={report.latitude} longitude={report.longitude} />
            ) : null}
            <View style={[styles.placeRow, headerRowDirection(isRTL)]}>
              <MapPin size={18} color={colors.secondaryText} />
              <Text style={[styles.meta, stretchTextStart()]}>{report.place_label}</Text>
            </View>
            {report.seen_at ? (
              <Text style={[styles.meta, stretchTextStart()]}>
                {formatLostFoundSeenChip(report.kind, report.seen_at) || formatLostFoundWhen(report.seen_at)}
              </Text>
            ) : null}
          </View>

          <View style={styles.card}>
            <StartLabel style={styles.cardTitle}>{t('lostFound.collar')}</StartLabel>
            <Text style={[styles.meta, stretchTextStart()]}>
              {report.collar ? t(`lostFound.collar_${report.collar}`) : t('lostFound.collar_unknown')}
            </Text>
            <Text style={[styles.meta, stretchTextStart()]}>{t(`lostFound.${report.pet_type}`)}</Text>
          </View>

          <View style={styles.card}>
            <StartLabel style={styles.cardTitle}>{t('lostFound.contact')}</StartLabel>
            <Text style={[styles.contact, stretchTextStart()]}>{report.contact_name}</Text>
            {report.contact_phone ? (
              <Pressable
                style={[styles.placeRow, headerRowDirection(isRTL)]}
                onPress={() => void Linking.openURL(`tel:${report.contact_phone}`)}
              >
                <Phone size={18} color={colors.brand} />
                <Text style={[styles.link, stretchTextStart()]}>{report.contact_phone}</Text>
              </Pressable>
            ) : null}
          </View>

          {error ? <Text style={[styles.errorInline, stretchTextStart()]}>{error}</Text> : null}
          {report.is_mine ? (
            <View style={styles.actions}>
              <Pressable style={styles.button} onPress={() => void resolve()}>
                <Text style={styles.buttonText}>
                  {report.status === 'resolved' ? t('lostFound.reopen') : t('lostFound.resolve')}
                </Text>
              </Pressable>
              <Pressable style={styles.danger} onPress={() => void remove()}>
                <Text style={styles.dangerText}>{t('lostFound.delete')}</Text>
              </Pressable>
            </View>
          ) : report.contact_phone ? (
            <Pressable
              style={styles.button}
              onPress={() => void Linking.openURL(`tel:${report.contact_phone}`)}
            >
              <Text style={styles.buttonText}>{t('lostFound.call')}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    loader: { marginTop: 40 },
    body: { padding: 20, gap: 12 },
    hero: { height: 280, borderRadius: 24, overflow: 'hidden' },
    photo: { width: '100%', height: '100%' },
    photoEmpty: { backgroundColor: c.panel },
    kind: {
      position: 'absolute',
      top: 16,
      padding: 6,
      borderRadius: 8,
    },
    kindLtr: { left: 16 },
    kindRtl: { right: 16 },
    kindLost: { backgroundColor: '#EF4444' },
    kindFound: { backgroundColor: '#1EC876' },
    kindText: { color: '#FFFFFF', fontFamily: 'Rubik-Medium', fontSize: 12, lineHeight: 16 },
    dots: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 12,
      justifyContent: 'center',
      gap: 6,
    },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' },
    dotActive: { backgroundColor: '#FFFFFF' },
    posted: { color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 12, lineHeight: 16 },
    title: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 24, lineHeight: 28 },
    resolved: { color: c.brand, fontFamily: 'Rubik-Medium', fontSize: 14 },
    text: { color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 16, lineHeight: 24 },
    card: {
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 16,
      gap: 12,
    },
    cardTitle: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 15 },
    placeRow: { alignItems: 'center', gap: 8 },
    meta: { flex: 1, color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 14, lineHeight: 20 },
    contact: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 15 },
    link: { color: c.brand, fontFamily: 'Rubik-Medium', fontSize: 16 },
    error: { color: '#EF4444', paddingHorizontal: 20, marginTop: 24, fontFamily: 'Rubik-Regular' },
    errorInline: { color: '#EF4444', fontFamily: 'Rubik-Regular' },
    actions: { marginTop: 8, gap: 10 },
    button: {
      height: PRIMARY_BUTTON.height,
      borderRadius: PRIMARY_BUTTON.borderRadius,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { color: '#FFFFFF', fontFamily: 'Rubik-Medium', fontSize: 16 },
    danger: { height: 48, alignItems: 'center', justifyContent: 'center' },
    dangerText: { color: '#EF4444', fontFamily: 'Rubik-Medium' },
  });
