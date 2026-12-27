import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import BottomSheetModal from '@/components/ui/BottomSheetModal';
import HeaderIconButton from '@/components/ui/HeaderIconButton';
import StartLabel from '@/components/ui/StartLabel';
import { t } from '@/i18n';
import { headerRowDirection, ltrLock } from '@/utils/rtl';
import type { LostFoundPetType, LostFoundPosted, LostFoundSort } from '@/services/lostFound';

export type LostFoundFilters = {
  petType: LostFoundPetType | 'all';
  radiusKm: number | null;
  posted: LostFoundPosted;
  sort: LostFoundSort;
};

export const DEFAULT_LOST_FOUND_FILTERS: LostFoundFilters = {
  petType: 'all',
  radiusKm: 5,
  posted: 'week',
  sort: 'nearest',
};

const DISTANCES: Array<number | null> = [1, 5, 10, 25, null];
const POSTED: LostFoundPosted[] = ['today', 'week', 'month', 'any'];

export default function LostFoundFiltersSheet({
  visible,
  value,
  onClose,
  onApply,
}: {
  visible: boolean;
  value: LostFoundFilters;
  onClose: () => void;
  onApply: (next: LostFoundFilters) => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <View style={[styles.sheet, ltrLock(), { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.handle} />
        <View style={[styles.header, headerRowDirection(isRTL)]}>
          <Text style={styles.title}>{t('lostFound.filters')}</Text>
          <HeaderIconButton onPress={onClose} accessibilityLabel={t('common.close')}>
            <X size={20} color={colors.primaryText} />
          </HeaderIconButton>
        </View>

        <View style={styles.block}>
          <StartLabel style={styles.label}>{t('lostFound.pet_type')}</StartLabel>
          <View style={[styles.chips, headerRowDirection(isRTL)]}>
            {(['all', 'dog', 'cat'] as const).map((item) => (
              <Chip
                key={item}
                label={item === 'all' ? t('lostFound.filter_all') : t(`lostFound.${item}`)}
                active={draft.petType === item}
                onPress={() => setDraft((current) => ({ ...current, petType: item }))}
              />
            ))}
          </View>
        </View>

        <View style={styles.block}>
          <StartLabel style={styles.label}>{t('lostFound.distance')}</StartLabel>
          <View style={[styles.chips, styles.wrap, headerRowDirection(isRTL)]}>
            {DISTANCES.map((km) => (
              <Chip
                key={km == null ? 'any' : String(km)}
                label={km == null ? t('lostFound.any_distance') : `${km}${t('lostFound.km_suffix')}`}
                active={draft.radiusKm === km}
                onPress={() => setDraft((current) => ({ ...current, radiusKm: km }))}
              />
            ))}
          </View>
        </View>

        <View style={styles.block}>
          <StartLabel style={styles.label}>{t('lostFound.date_posted')}</StartLabel>
          <View style={[styles.chips, styles.wrap, headerRowDirection(isRTL)]}>
            {POSTED.map((item) => (
              <Chip
                key={item}
                label={t(`lostFound.posted_${item}`)}
                active={draft.posted === item}
                onPress={() => setDraft((current) => ({ ...current, posted: item }))}
              />
            ))}
          </View>
        </View>

        <View style={styles.block}>
          <StartLabel style={styles.label}>{t('lostFound.sort_by')}</StartLabel>
          <View style={[styles.chips, headerRowDirection(isRTL)]}>
            {(['nearest', 'newest'] as const).map((item) => (
              <Chip
                key={item}
                label={t(`lostFound.sort_${item}`)}
                active={draft.sort === item}
                onPress={() => setDraft((current) => ({ ...current, sort: item }))}
              />
            ))}
          </View>
        </View>

        <View style={[styles.actions, headerRowDirection(isRTL)]}>
          <Pressable
            style={styles.clear}
            onPress={() => setDraft({ petType: 'all', radiusKm: null, posted: 'any', sort: 'newest' })}
          >
            <Text style={styles.clearText}>{t('lostFound.clear_all')}</Text>
          </Pressable>
          <Pressable
            style={styles.apply}
            onPress={() => {
              onApply(draft);
              onClose();
            }}
          >
            <Text style={styles.applyText}>{t('lostFound.apply')}</Text>
          </Pressable>
        </View>
      </View>
    </BottomSheetModal>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable onPress={onPress} style={[styles.chip, active ? styles.chipActive : null]}>
      <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    sheet: {
      backgroundColor: c.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 8,
      gap: 22,
    },
    handle: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: 100,
      backgroundColor: c.disabled,
      marginBottom: 8,
    },
    header: { alignItems: 'center', justifyContent: 'space-between' },
    title: {
      color: c.primaryText,
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
    },
    block: { gap: 16 },
    label: {
      color: c.primaryText,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
    },
    chips: { gap: 8, alignItems: 'center' },
    wrap: { flexWrap: 'wrap' },
    chip: {
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.brand },
    chipText: {
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
    },
    chipTextActive: { color: '#F6F7F9', fontFamily: 'Rubik-Medium' },
    actions: { gap: 16, marginTop: 8 },
    clear: {
      height: PRIMARY_BUTTON.height,
      paddingHorizontal: 16,
      borderRadius: PRIMARY_BUTTON.borderRadius,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    clearText: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 16 },
    apply: {
      flex: 1,
      height: PRIMARY_BUTTON.height,
      borderRadius: PRIMARY_BUTTON.borderRadius,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    applyText: { color: '#F6F7F9', fontFamily: 'Rubik-Medium', fontSize: 16 },
  });
