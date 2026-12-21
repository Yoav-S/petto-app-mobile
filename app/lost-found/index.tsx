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
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import { listLostFound, type LostFoundKind, type LostFoundReport } from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection } from '@/utils/rtl';

const FILTERS: Array<LostFoundKind | 'all'> = ['all', 'lost', 'found'];

export default function LostFoundListScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const [filter, setFilter] = useState<LostFoundKind | 'all'>('all');
  const [items, setItems] = useState<LostFoundReport[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const loadingMoreRef = useRef(false);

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
          contentContainerStyle={styles.list}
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
            <Text style={styles.empty}>{error || t('lostFound.empty')}</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => router.push(`/lost-found/${item.id}` as never)}
            >
              {item.photos[0] ? (
                <Image source={{ uri: item.photos[0] }} style={styles.photo} contentFit="cover" />
              ) : (
                <View style={styles.photo} />
              )}
              <Text style={styles.kind}>
                {t(`lostFound.filter_${item.kind}`)} · {t(`lostFound.${item.pet_type}`)}
                {item.pet_name ? ` · ${item.pet_name}` : ''}
                {item.status === 'resolved' ? ` · ${t('lostFound.resolved')}` : ''}
              </Text>
              <Text style={styles.body} numberOfLines={3}>{item.description}</Text>
              <Text style={styles.meta}>
                {item.place_label}
                {item.seen_at ? ` · ${new Date(item.seen_at).toLocaleString()}` : ''}
              </Text>
            </Pressable>
          )}
        />
      )}
      <Pressable
        style={[styles.fab, isRTL ? styles.fabRtl : styles.fabLtr]}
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
      paddingHorizontal: 12,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.brand },
    chipText: { color: c.primaryText, fontSize: 13 },
    chipTextActive: { color: '#FFFFFF' },
    loader: { marginTop: 32 },
    more: { marginVertical: 16 },
    list: { padding: 20, paddingBottom: 100, gap: 16 },
    empty: { color: c.secondaryText, textAlign: 'center', marginTop: 40 },
    card: {
      backgroundColor: c.surface,
      borderRadius: 20,
      overflow: 'hidden',
      paddingBottom: 14,
    },
    photo: { width: '100%', height: 160, backgroundColor: c.panel },
    kind: { marginTop: 12, marginHorizontal: 14, color: c.brand, fontSize: 13 },
    body: { marginTop: 6, marginHorizontal: 14, color: c.primaryText, fontSize: 15, lineHeight: 20 },
    meta: { marginTop: 8, marginHorizontal: 14, color: c.secondaryText, fontSize: 13 },
    fab: {
      position: 'absolute',
      bottom: 28,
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
