import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MapPin, Phone } from 'lucide-react-native';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import LostFoundMapPreview from '@/components/lost-found/LostFoundMapPreview';
import { deleteLostFound, getLostFound, setLostFoundStatus, type LostFoundReport } from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';
import { formatLostFoundWhen } from '@/utils/lostFoundFormat';

export default function LostFoundDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const [report, setReport] = useState<LostFoundReport | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const align = textAlignStart();

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      void getLostFound(id)
        .then((row) => {
          setReport(row);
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

  const title = report?.pet_name?.trim() || t('lostFound.title');

  return (
    <View style={styles.screen}>
      <SettingsHeader title={title} rounded />
      {!report ? (
        error ? (
          <Text style={[styles.error, align]}>{error}</Text>
        ) : (
          <ActivityIndicator style={styles.loader} color={colors.brand} />
        )
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.photos, isRTL ? styles.photosRtl : styles.photosLtr]}
          >
            {report.photos.map((uri) => (
              <Image key={uri} source={{ uri }} style={styles.photo} contentFit="cover" />
            ))}
          </ScrollView>
          <Text style={[styles.kind, align]}>
            {[
              t(`lostFound.filter_${report.kind}`),
              t(`lostFound.${report.pet_type}`),
              report.status === 'resolved' ? t('lostFound.resolved') : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={[styles.text, align]}>{report.description}</Text>
          {report.latitude != null && report.longitude != null ? (
            <LostFoundMapPreview latitude={report.latitude} longitude={report.longitude} />
          ) : null}
          <View style={[styles.placeRow, headerRowDirection(isRTL)]}>
            <MapPin size={18} color={colors.secondaryText} />
            <Text style={[styles.meta, align]}>{report.place_label}</Text>
          </View>
          {report.seen_at ? <Text style={[styles.meta, align]}>{formatLostFoundWhen(report.seen_at)}</Text> : null}
          <Text style={[styles.contact, align]}>{report.contact_name}</Text>
          {report.contact_phone ? (
            <Pressable
              style={[styles.placeRow, headerRowDirection(isRTL)]}
              onPress={() => void Linking.openURL(`tel:${report.contact_phone}`)}
            >
              <Phone size={18} color={colors.brand} />
              <Text style={[styles.link, align]}>{report.contact_phone}</Text>
            </Pressable>
          ) : null}
          {error ? <Text style={[styles.errorInline, align]}>{error}</Text> : null}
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
    body: { padding: 20, gap: 12, paddingBottom: 40 },
    photos: { gap: 10 },
    photosLtr: { direction: 'ltr' },
    photosRtl: { direction: 'rtl' },
    photo: { width: 280, height: 220, borderRadius: 20, backgroundColor: c.panel },
    kind: { color: c.brand, fontFamily: 'Rubik-Medium', fontSize: 14 },
    text: { color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 16, lineHeight: 22 },
    placeRow: { alignItems: 'center', gap: 8 },
    meta: { flex: 1, color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 14 },
    contact: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 15 },
    link: { color: c.brand, fontFamily: 'Rubik-Medium', fontSize: 16 },
    error: { color: '#EF4444', paddingHorizontal: 20, marginTop: 24, fontFamily: 'Rubik-Regular' },
    errorInline: { color: '#EF4444', fontFamily: 'Rubik-Regular' },
    actions: { marginTop: 12, gap: 10 },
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
