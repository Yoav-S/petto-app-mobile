import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useLocale, useT } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import { HeaderScrollScreen } from '@/components/ui/HeaderScrollLayout';
import { SignOutModal } from '@/components/ui/ConfirmModal';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { chevronForwardIcon, headerRowDirection, textAlignStart } from '@/utils/rtl';

interface SettingsRow {
  key: string;
  route: string;
}

const ROWS: SettingsRow[] = [
  { key: 'account', route: '/settings/account' },
  { key: 'notifications', route: '/settings/notifications' },
  { key: 'theme', route: '/settings/theme' },
  { key: 'language', route: '/settings/language' },
  { key: 'analytics', route: '/settings/analytics' },
  { key: 'help', route: '/settings/help' },
  { key: 'privacy', route: '/settings/privacy' },
  { key: 'terms', route: '/settings/terms' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { locale, isRTL } = useLocale();
  const t = useT();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const languageLabel = t(`settings.language_${locale}`);
  const labelAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);

  return (
    <>
    <HeaderScrollScreen
      header={<SettingsHeader key={locale} title={t('settings.title')} rounded />}
      contentGap={4}
      chromePaddingBottom={0}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        {ROWS.map((row) => (
          <ListRowPressable
            key={row.key}
            style={[styles.row, rowDir]}
            onPress={() => router.push(row.route as never)}
            accessibilityRole="button"
          >
            <Text style={[styles.rowLabel, labelAlign]} numberOfLines={1}>
              {t(`settings.${row.key}`)}
            </Text>
            <View style={[styles.rowEnd, rowDir]}>
              {row.key === 'language' ? (
                <Text style={[styles.rowValue, labelAlign]}>{languageLabel}</Text>
              ) : null}
              <Ionicons name={chevronForwardIcon()} size={24} color={colors.primaryText} />
            </View>
          </ListRowPressable>
        ))}
      </View>

      <ListRowPressable
        style={[styles.signOut, rowDir]}
        onPress={() => setSignOutVisible(true)}
        accessibilityRole="button"
      >
        <Feather name="log-out" size={24} color={colors.error} />
        <Text style={[styles.signOutText, labelAlign]}>{t('common.sign_out')}</Text>
      </ListRowPressable>
    </HeaderScrollScreen>
    <SignOutModal
      visible={signOutVisible}
      onCancel={() => setSignOutVisible(false)}
      onConfirm={() => {
        setSignOutVisible(false);
        void signOut();
      }}
    />
    </>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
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
    height: 56,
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
  rowEnd: {
    alignItems: 'center',
    height: 24,
    gap: 16,
  },
  rowValue: {
    fontFamily: 'Rubik-Regular',
    fontSize: 12,
    lineHeight: 16,
    color: c.secondaryText,
  },
  signOut: {
    alignItems: 'center',
    gap: 8,
    marginTop: 'auto',
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  signOutText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    lineHeight: 20,
    color: c.error,
  },
});
