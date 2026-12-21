import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import { deleteLostFound, getLostFound, setLostFoundStatus, type LostFoundReport } from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';

export default function LostFoundDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const [report, setReport] = useState<LostFoundReport | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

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

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('lostFound.title')} rounded />
      {!report ? (
        error ? (
          <Text style={styles.error}>{error}</Text>
        ) : (
          <ActivityIndicator style={styles.loader} color={colors.brand} />
        )
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
            {report.photos.map((uri) => (
              <Image key={uri} source={{ uri }} style={styles.photo} contentFit="cover" />
            ))}
          </ScrollView>
          <Text style={styles.kind}>
            {t(`lostFound.filter_${report.kind}`)} · {t(`lostFound.${report.pet_type}`)}
            {report.pet_name ? ` · ${report.pet_name}` : ''}
            {report.status === 'resolved' ? ` · ${t('lostFound.resolved')}` : ''}
          </Text>
          <Text style={styles.text}>{report.description}</Text>
          <Text style={styles.meta}>{report.place_label}</Text>
          {report.seen_at ? <Text style={styles.meta}>{new Date(report.seen_at).toLocaleString()}</Text> : null}
          <Text style={styles.meta}>{report.contact_name}</Text>
          {report.contact_phone ? (
            <Pressable onPress={() => void Linking.openURL(`tel:${report.contact_phone}`)}>
              <Text style={styles.link}>{report.contact_phone}</Text>
            </Pressable>
          ) : null}
          {error ? <Text style={styles.errorInline}>{error}</Text> : null}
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
    body: { padding: 20, gap: 10, paddingBottom: 40 },
    photos: { gap: 10 },
    photo: { width: 280, height: 220, borderRadius: 20, backgroundColor: c.panel },
    kind: { color: c.brand, fontSize: 14 },
    text: { color: c.primaryText, fontSize: 16, lineHeight: 22 },
    meta: { color: c.secondaryText, fontSize: 14 },
    link: { color: c.brand, fontSize: 16 },
    error: { color: '#EF4444', paddingHorizontal: 20, marginTop: 24 },
    errorInline: { color: '#EF4444' },
    actions: { marginTop: 12, gap: 10 },
    button: {
      height: 48,
      borderRadius: 14,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { color: '#FFFFFF' },
    danger: { height: 48, alignItems: 'center', justifyContent: 'center' },
    dangerText: { color: '#EF4444' },
  });
