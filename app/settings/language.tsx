import React from 'react';
import { View, Text, StyleSheet, Pressable, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { type AppLocale } from '@/i18n';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale, useT } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import { HeaderScrollScreen } from '@/components/ui/HeaderScrollLayout';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

const OPTIONS: AppLocale[] = ['en', 'ro', 'ru', 'he'];

export default function LanguageSettingsScreen() {
  const { locale, isRTL, setLocale } = useLocale();
  const t = useT();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const labelAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);

  return (
    <HeaderScrollScreen
      header={<SettingsHeader key={locale} title={t('settings.language')} rounded />}
      contentGap={4}
      chromePaddingBottom={0}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        {OPTIONS.map((code) => {
          const selected = locale === code;
          return (
            <Pressable
              key={code}
              style={[styles.row, rowDir]}
              onPress={() => {
                Keyboard.dismiss();
                setLocale(code);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.rowLabel, labelAlign]}>{t(`settings.language_${code}`)}</Text>
              <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
                {selected && (
                  <Ionicons name="checkmark" size={16} color={colors.button.primaryText} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </HeaderScrollScreen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
    },
    card: {
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingRight: 20,
      paddingBottom: 22,
      paddingLeft: 20,
      gap: 4,
    },
    row: {
      minHeight: 56,
      boxSizing: 'border-box',
      borderRadius: 16,
      padding: 16,
      backgroundColor: c.background,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    rowLabel: {
      flex: 1,
      flexShrink: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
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
  });
