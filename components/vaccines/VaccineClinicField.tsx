import React from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { centeredInputText } from '@/constants/textField';
import AppTextInput from '@/components/ui/AppTextInput';
import { t } from '@/i18n';
import StartLabel from '@/components/ui/StartLabel';
import { inputStart } from '@/utils/rtl';

interface VaccineClinicFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  onFocus?: TextInputProps['onFocus'];
  style?: StyleProp<ViewStyle>;
}

/** Static label + placeholder that only disappears when the user types. */
export default function VaccineClinicField({
  value,
  onChangeText,
  onBlur,
  onFocus,
  style,
}: VaccineClinicFieldProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const label = t('vaccines.vet_clinic');

  return (
    <View style={[styles.card, style]}>
      <View style={styles.inner}>
        <StartLabel style={styles.label}>{label}</StartLabel>
        <AppTextInput
          style={[styles.input, inputStart()]}
          value={value}
          onChangeText={onChangeText}
          onBlur={onBlur}
          onFocus={onFocus}
          placeholder={t('vaccines.vet_clinic_placeholder')}
          placeholderTextColor={colors.secondaryText}
          textAlignVertical="center"
          submitBehavior="blurAndSubmit"
        />
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.surface,
      justifyContent: 'center',
    },
    inner: {
      width: '100%',
      gap: 6,
    },
    label: {
      fontFamily: 'Rubik-Regular',
      fontWeight: '400',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      alignSelf: 'stretch',
      width: '100%',
    },
    input: {
      ...centeredInputText({
        fontFamily: 'Rubik-Regular',
        fontSize: 16,
        lineHeight: 24,
        color: c.primaryText,
      }),
    },
  });
