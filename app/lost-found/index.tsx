import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import { listLostFound, type LostFoundKind, type LostFoundReport } from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';
import { formatLostFoundWhen } from '@/utils/lostFoundFormat';

const FILTERS: Array<LostFoundKind | 'all'> = ['all', 'lost', 'found'];

export default function LostFoundListScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<LostFoundKind | 'all'>('all');
  const [items, setItems] = useState<LostFoundReport[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const loadingMoreRef = useRef(false);
  const align = textAlignStart();

  const load = useCallback(async (next: LostFoundKind | 'all', offset = 0) => {
    if (offset === 0) {
      setLoading(true);
      setError('');
    } else {
      setLoadingMore(true);
    }
    try {
      const page = await listLostFound(next === 'all' ? null : next, offset);
      setItems((current) => (offset === 0 ? page.items ?? [] : [...current, ...(page.items ?? [])]));
      setHasMore(Boolean(page.has_more));
    } catch (err) {
      setError(getErrorMessage(err));
      if (offset === 0) setItems([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      loadingMoreRef.current = false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(filter, 0);
    }, [filter, load]),
  );

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('lostFound.title')} rounded />
      <View style={[styles.filters, headerRowDirection(isRTL)]}>
        {FILTERS.map((item) => {
          const active = filter === item;
          return (
            <Pressable
              key={item}
              onPress={() => setFilter(item)}
              style={[styles.chip, active ? styles.chipActive : null]}
            >
              <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
                {t(`lostFound.filter_${item}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {loading ? (
        <ActivityIndicator style={styles.loader} color={colors.brand} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { paddingBottom: 100 + insets.bottom }]}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (!hasMore || loadingMoreRef.current) return;
            loadingMoreRef.current = true;
            void load(filter, items.length);
          }}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={styles.more} color={colors.brand} /> : null
          }
          ListEmptyComponent={
            <Text style={[styles.empty, align]}>{error || t('lostFound.empty')}</Text>
          }
          renderItem={({ item }) => {
            const when = formatLostFoundWhen(item.seen_at);
            const meta = [
              t(`lostFound.filter_${item.kind}`),
              t(`lostFound.${item.pet_type}`),
              item.pet_name,
              item.status === 'resolved' ? t('lostFound.resolved') : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <Pressable
                style={styles.card}
                onPress={() => router.push(`/lost-found/${item.id}` as never)}
              >
                {item.photos[0] ? (
                  <Image source={{ uri: item.photos[0] }} style={styles.photo} contentFit="cover" />
                ) : (
                  <View style={styles.photo} />
                )}
                <Text style={[styles.body, align]} numberOfLines={3}>
                  {item.description}
                </Text>
                <Text style={[styles.meta, align]}>{meta}</Text>
                <Text style={[styles.place, align]}>
                  {[item.place_label, when].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            );
          }}
        />
      )}
      <Pressable
        style={[
          styles.fab,
          isRTL ? styles.fabRtl : styles.fabLtr,
          { bottom: 20 + insets.bottom },
        ]}
        onPress={() => router.push('/lost-found/create' as never)}
        accessibilityRole="button"
        accessibilityLabel={t('lostFound.create')}
      >
        <Plus size={24} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    filters: { gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
    chip: {
      height: 32,
      paddingHorizontal: 14,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.brand },
    chipText: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 13 },
    chipTextActive: { color: '#FFFFFF' },
    loader: { marginTop: 32 },
    more: { marginVertical: 16 },
    list: { paddingHorizontal: 20, paddingTop: 8, gap: 20 },
    empty: { color: c.secondaryText, textAlign: 'center', marginTop: 40, fontFamily: 'Rubik-Regular' },
    card: { gap: 8 },
    photo: { width: '100%', height: 180, borderRadius: 20, backgroundColor: c.panel },
    body: { color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 15, lineHeight: 20 },
    meta: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 13 },
    place: { color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 13 },
    fab: {
      position: 'absolute',
      width: 56,
      height: 56,
      borderRadius: 16,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fabLtr: { right: 20 },
    fabRtl: { left: 20 },
  });
