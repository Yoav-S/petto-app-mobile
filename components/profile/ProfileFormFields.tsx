import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  type KeyboardTypeOptions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { centeredInputText } from '@/constants/textField';
import AppTextInput from '@/components/ui/AppTextInput';
import { headerRowDirection, inputStart, stretchTextStart } from '@/utils/rtl';
import type { TextFieldFocusHandler } from '@/hooks/useKeyboardAwareScroll';

const CARD_SHADOW = {
  shadowColor: '#2D2D2A',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.04,
  shadowRadius: 20,
  boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
  elevation: 3,
};

interface CardShellProps {
  minHeight: number;
  children: React.ReactNode;
}

function CardShell({ minHeight, children }: CardShellProps) {
  const styles = useThemedStyles(makeStyles);
  return <View style={[styles.card, CARD_SHADOW, { minHeight }]}>{children}</View>;
}

type FocusHandler = TextFieldFocusHandler;

/** Pet name — always present, Rubik Medium 20/24, no floating label. */
export function ProfileNameField({
  value,
  onChangeText,
  onFocus,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onFocus?: FocusHandler;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  return (
    <CardShell minHeight={52}>
      <AppTextInput
        style={[styles.nameInput, inputStart()]}
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={colors.secondaryText}
        textAlignVertical="center"
        onFocus={onFocus}
      />
    </CardShell>
  );
}

/**
 * Optional text field with a static top label. The input stays still;
 * only the placeholder disappears when the user types.
 */
export function ProfileTextField({
  label,
  value,
  onChangeText,
  keyboardType,
  autoCapitalize = 'sentences',
  minHeight = 78,
  maxLength,
  onFocus,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  minHeight?: number;
  maxLength?: number;
  onFocus?: FocusHandler;
}) {
  const styles = useThemedStyles(makeStyles);
  const labelAlign = stretchTextStart();

  return (
    <CardShell minHeight={minHeight}>
      <View style={styles.inner}>
        <Text style={[styles.fieldLabel, labelAlign]}>{label}</Text>
        <AppTextInput
          style={[styles.textInput, inputStart()]}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          maxLength={maxLength}
          textAlignVertical="center"
          onFocus={onFocus}
        />
      </View>
    </CardShell>
  );
}

/** Read-only card that opens a picker (e.g. birth date). */
export function ProfileSelectField({
  label,
  valueText,
  onPress,
  showIcon = true,
}: {
  label: string;
  valueText: string | null;
  onPress: () => void;
  showIcon?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const labelAlign = stretchTextStart();
  const rowDir = headerRowDirection(isRTL);
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <CardShell minHeight={78}>
        <View style={[styles.selectRow, rowDir]}>
          <View style={[styles.inner, styles.selectTextWrap]}>
            <Text style={[styles.fieldLabel, labelAlign]}>{label}</Text>
            <Text
              style={[
                valueText ? styles.selectValue : styles.selectPlaceholder,
                labelAlign,
              ]}
              numberOfLines={1}
            >
              {valueText ?? ' '}
            </Text>
          </View>
          {showIcon ? (
            <Ionicons name="calendar-outline" size={20} color={colors.secondaryText} />
          ) : null}
        </View>
      </CardShell>
    </Pressable>
  );
}

export interface PillOption {
  value: string;
  label: string;
}

/** Title + a row of selectable pills (sex, neutered). */
export function ProfilePillField({
  label,
  options,
  value,
  onChange,
  layout = 'default',
}: {
  label: string;
  options: PillOption[];
  value: string | null;
  onChange: (value: string) => void;
  /** Figma sex row floors: 36 tall, gap 16; male 67, female 87 — pills grow with their label. */
  layout?: 'default' | 'sex';
}) {
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const labelAlign = stretchTextStart();
  const rowDir = headerRowDirection(isRTL);
  return (
    <CardShell minHeight={90}>
      <Text style={[styles.fieldLabel, labelAlign]}>{label}</Text>
      <View style={[styles.pillRow, layout === 'sex' && styles.pillRowSex, rowDir]}>
        {options.map((option) => {
          const selected = value === option.value;
          const pillSizeStyle =
            layout === 'sex'
              ? option.value === 'male'
                ? styles.pillSexMale
                : option.value === 'female'
                  ? styles.pillSexFemale
                  : styles.pillDefault
              : styles.pillDefault;
          return (
            <TouchableOpacity
              key={option.value}
              style={[
                pillSizeStyle,
                selected ? styles.pillSelected : styles.pillUnselected,
              ]}
              onPress={() => onChange(option.value)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                style={[
                  styles.pillText,
                  selected ? styles.pillTextSelected : styles.pillTextUnselected,
                ]}
                numberOfLines={1}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </CardShell>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      width: '100%',
      backgroundColor: c.surface,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
      justifyContent: 'center',
    },
    inner: {
      gap: 6,
      width: '100%',
    },
    fieldLabel: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      alignSelf: 'stretch',
    },
    nameInput: {
      ...centeredInputText({
        fontFamily: 'Rubik-Medium',
        fontSize: 20,
        lineHeight: 24,
        color: c.primaryText,
      }),
    },
    textInput: {
      ...centeredInputText({
        fontFamily: 'Rubik-Regular',
        fontSize: 16,
        lineHeight: 24,
        color: c.primaryText,
      }),
    },
    selectRow: {
      alignItems: 'center',
      gap: 12,
    },
    selectTextWrap: {
      flex: 1,
    },
    selectValue: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    selectPlaceholder: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.secondaryText,
    },
    pillRow: {
      alignItems: 'center',
      gap: 12,
      marginTop: 10,
    },
    pillRowSex: {
      minHeight: 36,
      gap: 16,
    },
    pillDefault: {
      minWidth: 87,
      minHeight: 36,
      borderRadius: 12,
      paddingVertical: 6,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillSexMale: {
      minWidth: 67,
      minHeight: 36,
      borderRadius: 12,
      paddingVertical: 6,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillSexFemale: {
      minWidth: 87,
      minHeight: 36,
      borderRadius: 12,
      paddingVertical: 6,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillSelected: {
      backgroundColor: c.brand,
      shadowColor: '#1E1E1E',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.04,
      shadowRadius: 10,
      boxShadow: '0px 3px 10px rgba(30, 30, 30, 0.040)',
      elevation: 2,
    },
    pillUnselected: {
      backgroundColor: c.inactiveControl,
    },
    pillText: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 20,
      textAlign: 'center',
    },
    pillTextSelected: {
      fontFamily: 'Rubik-Medium',
      color: c.button.primaryText,
    },
    pillTextUnselected: {
      color: c.primaryText,
    },
  });
