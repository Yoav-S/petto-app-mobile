import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import { formatWeightKg } from '@/utils/localeFormat';
import { headerRowDirection } from '@/utils/rtl';
import type { Pet } from '@/types/api';

const EMPTY_VALUE = '\u2014';

interface PetProfilePanelProps {
  pet: Pet | null;
}

function formatBirthDate(iso?: string | null): string {
  if (!iso) return EMPTY_VALUE;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (match) return `${match[3]}.${match[2]}.${match[1]}`;
  return EMPTY_VALUE;
}

function formatSex(sex?: string | null): string {
  if (!sex) return EMPTY_VALUE;
  const key = sex.toLowerCase();
  if (key === 'male' || key === 'female') return t(`profile.sex_${key}`);
  return sex;
}

function formatWeight(weight?: number | null): string {
  if (weight == null) return EMPTY_VALUE;
  return formatWeightKg(weight);
}

function formatNeutered(value?: boolean | null): string {
  if (value == null) return EMPTY_VALUE;
  return value ? t('common.yes') : t('common.no');
}

function DetailCard({
  label,
  value,
  flex,
  isRTL,
}: {
  label: string;
  value: string;
  flex: number;
  isRTL: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const align = {
    textAlign: (isRTL ? 'right' : 'left') as 'left' | 'right',
    writingDirection: (isRTL ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
  };
  return (
    // Physical LTR shell — textAlign right in Hebrew (no root-direction double flip).
    <View style={[styles.card, styles.cardLtr, { flex }]}>
      <Text style={[styles.label, align]} allowFontScaling={false}>
        {label}
      </Text>
      <Text style={[styles.value, align]} numberOfLines={2} allowFontScaling={false}>
        {value}
      </Text>
    </View>
  );
}

export default function PetProfilePanel({ pet }: PetProfilePanelProps) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const rowDir = headerRowDirection(isRTL);

  return (
    <View style={styles.grid}>
      <View style={[styles.row, rowDir]}>
        <DetailCard label={t('profile.sex')} value={formatSex(pet?.sex)} flex={164} isRTL={isRTL} />
        <DetailCard
          label={t('profile.birth_date')}
          value={formatBirthDate(pet?.birth_date)}
          flex={163}
          isRTL={isRTL}
        />
      </View>
      <View style={[styles.row, rowDir]}>
        <DetailCard
          label={t('profile.color')}
          value={pet?.color || EMPTY_VALUE}
          flex={229}
          isRTL={isRTL}
        />
        <DetailCard
          label={t('profile.weight')}
          value={formatWeight(pet?.weight)}
          flex={98}
          isRTL={isRTL}
        />
      </View>
      <View style={[styles.row, rowDir]}>
        <DetailCard
          label={t('profile.neutered')}
          value={formatNeutered(pet?.is_neutered)}
          flex={150}
          isRTL={isRTL}
        />
        <DetailCard
          label={t('profile.chip_id')}
          value={pet?.chip_id || EMPTY_VALUE}
          flex={177}
          isRTL={isRTL}
        />
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    grid: {
      width: '100%',
      gap: 8,
    },
    row: {
      alignItems: 'stretch',
      gap: 8,
    },
    card: {
      minHeight: 100,
      borderRadius: 20,
      backgroundColor: c.iconChip,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.080)',
      elevation: 2,
      paddingTop: 16,
      paddingHorizontal: 12,
      paddingBottom: 12,
      gap: 8,
      overflow: 'visible',
    },
    cardLtr: {
      direction: 'ltr',
    },
    label: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      flexShrink: 0,
      width: '100%',
    },
    value: {
      fontFamily: 'Rubik-Regular',
      fontSize: 20,
      lineHeight: 24,
      color: c.primaryText,
      width: '100%',
    },
  });
