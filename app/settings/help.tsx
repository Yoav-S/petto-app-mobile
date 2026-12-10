import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale, useT } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import { HeaderScrollScreen } from '@/components/ui/HeaderScrollLayout';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

/** Users write here; Cloudflare forwards to pettoservices@gmail.com. */
const SUPPORT_EMAIL = 'support@ragly.cloud';

export default function HelpSettingsScreen() {
  const { locale, isRTL } = useLocale();
  const t = useT();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const labelAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);

  const handleEmailPress = async () => {
    const subject = encodeURIComponent(t('settings.support_email_subject'));
    const body = encodeURIComponent(t('settings.support_email_body'));
    const mailto = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
    try {
      await Linking.openURL(mailto);
    } catch {
      Alert.alert(
        t('settings.contact_support'),
        `${t('settings.support_email_fallback')}\n${SUPPORT_EMAIL}`,
      );
    }
  };

  return (
    <HeaderScrollScreen
      header={<SettingsHeader key={locale} title={t('settings.support_title')} rounded />}
      contentGap={4}
      chromePaddingBottom={0}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        {/* LTR shell + physical start align — avoids iOS LTR / Android double-flip. */}
        <View style={[styles.block, styles.shellLtr]}>
          <Text style={[styles.label, labelAlign]}>{t('settings.contact_support')}</Text>
          <TouchableOpacity
            style={[styles.emailRow, rowDir]}
            onPress={handleEmailPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={t('settings.contact_support')}
          >
            <Ionicons name="mail-outline" size={24} color={colors.primaryText} />
            <Text style={styles.email} numberOfLines={1}>
              {SUPPORT_EMAIL}
            </Text>
          </TouchableOpacity>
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
    },
    shellLtr: {
      direction: 'ltr',
    },
    block: {
      gap: 6,
    },
    label: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      width: '100%',
    },
    emailRow: {
      height: 56,
      boxSizing: 'border-box',
      borderRadius: 16,
      padding: 16,
      backgroundColor: c.background,
      alignItems: 'center',
      gap: 12,
    },
    email: {
      flexShrink: 1,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
      // Address is Latin — keep LTR glyphs even in Hebrew UI.
      writingDirection: 'ltr',
      textAlign: 'left',
    },
  });
