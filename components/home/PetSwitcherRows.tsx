import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t } from '@/i18n';
import type { Pet } from '@/types/api';
import { petPhotoRecyclingKey, petPhotoSource } from '@/utils/petPhotoSource';
import PetPhotoImage from '@/components/ui/PetPhotoImage';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export function petTypeLabel(type: string): string {
  const key = `petOnboarding.${type.toLowerCase()}`;
  const label = t(key);
  return label === key ? type : label;
}

interface PetSwitcherRowProps {
  pet: Pet;
  selected: boolean;
  onPress: () => void;
}

export function PetSwitcherRow({ pet, selected, onPress }: PetSwitcherRowProps) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const align = textAlignStart();
  const locked = Boolean(pet.locked);

  return (
    <ListRowPressable
      style={[styles.row, rowDir, locked && styles.rowLocked]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: locked }}
    >
      <View style={[styles.left, rowDir]}>
        <PetPhotoImage
          recyclingKey={petPhotoRecyclingKey(pet)}
          source={petPhotoSource(pet)}
          style={styles.avatar}
          contentFit="cover"
        />
        <View style={styles.copy}>
          <Text style={[styles.name, align]} numberOfLines={1}>
            {pet.name}
          </Text>
          <Text style={[styles.type, align]} numberOfLines={1}>
            {pet.breed?.trim() || petTypeLabel(pet.type)}
          </Text>
        </View>
      </View>
      {locked ? (
        <Ionicons name="lock-closed" size={18} color={colors.secondaryText} />
      ) : (
        <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
          {selected ? (
            <Ionicons name="checkmark" size={16} color={colors.button.primaryText} />
          ) : null}
        </View>
      )}
    </ListRowPressable>
  );
}

interface AddPetRowProps {
  onPress: () => void;
}

export function AddPetRow({ onPress }: AddPetRowProps) {
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const align = textAlignStart();

  return (
    <ListRowPressable
      style={[styles.addRow, headerRowDirection(isRTL)]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('home.add_pet')}
    >
      <View style={styles.addIconOuter}>
        <View style={styles.addIconInner}>
          <View style={[styles.plusBar, styles.plusVertical]} />
          <View style={[styles.plusBar, styles.plusHorizontal]} />
        </View>
      </View>
      <Text style={[styles.addLabel, align]}>{t('home.add_pet')}</Text>
    </ListRowPressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    row: {
      width: '100%',
      maxWidth: '100%',
      height: 56,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    rowLocked: {
      opacity: 0.55,
    },
    left: {
      flex: 1,
      alignItems: 'center',
      gap: 16,
    },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: 16,
      backgroundColor: c.panel,
    },
    copy: {
      flex: 1,
      gap: 4,
      justifyContent: 'center',
    },
    name: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    type: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
    checkbox: {
      width: 20,
      height: 20,
      margin: 2,
      boxSizing: 'border-box',
      borderRadius: 999,
      borderWidth: 2,
      borderColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    checkboxChecked: {
      backgroundColor: c.brand,
      borderColor: c.brand,
    },
    addRow: {
      width: '100%',
      maxWidth: '100%',
      height: 60,
      alignItems: 'center',
      gap: 16,
    },
    addIconOuter: {
      width: 60,
      height: 60,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addIconInner: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plusBar: {
      position: 'absolute',
      backgroundColor: c.primaryText,
      borderRadius: 2,
    },
    plusVertical: {
      width: 3.33,
      height: 26.67,
    },
    plusHorizontal: {
      width: 26.67,
      height: 3.33,
    },
    addLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
  });
