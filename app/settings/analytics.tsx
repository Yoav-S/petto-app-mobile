import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useLocale, useT } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import Toggle from '@/components/settings/Toggle';
import { HeaderScrollScreen } from '@/components/ui/HeaderScrollLayout';
import { setAnalyticsConsent, useAnalyticsConsent } from '@/services/analyticsConsent';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export default function AnalyticsSettingsScreen() {
  const { locale, isRTL } = useLocale();
  const align = textAlignStart();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const analyticsOn = useAnalyticsConsent() === 'granted';

  const toggleAnalytics = (next: boolean) => {
    void setAnalyticsConsent(next ? 'granted' : 'denied');
  };

  return (
    <HeaderScrollScreen
      header={<SettingsHeader key={locale} title={t('settings.analytics')} rounded />}
      contentGap={4}
      chromePaddingBottom={0}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        <View style={[styles.row, headerRowDirection(isRTL)]}>
          <View style={styles.copy}>
            <Text style={[styles.rowTitle, align]}>{t('settings.analytics_usage')}</Text>
            <Text style={[styles.subtitle, align]}>{t('settings.analytics_subtitle')}</Text>
          </View>
          <Toggle value={analyticsOn} onValueChange={toggleAnalytics} />
        </View>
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
      borderRadius: 16,
      padding: 16,
      backgroundColor: c.background,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },
    rowTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    subtitle: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
  });
