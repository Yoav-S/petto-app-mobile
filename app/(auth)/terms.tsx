import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { t, currentLocale } from '@/i18n';
import { type ThemeColors } from '@/constants/theme';
import {
  DOCUMENT_SCROLL_END_CLEARANCE,
  HEADER_BELOW_SAFE_AREA,
  LEGAL_TAB_BAR,
  LIST_HEADER_CONTENT_GAP,
  PAGE_HORIZONTAL_PADDING,
} from '@/constants/layout';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useThemedStatusBar } from '@/context/SystemBarsContext';
import {
  LEGAL_LAST_UPDATED_ISO,
  privacyPolicyBlocks,
  termsOfServiceBlocks,
} from '@/constants/legalContent';
import { LegalBlocks } from '@/components/settings/LegalScreen';
import ListScrollLayout from '@/components/ui/ListScrollLayout';
import { useLocale } from '@/context/LocaleContext';
import { chevronBackIcon, headerRowDirection, textAlignStart } from '@/utils/rtl';

type Tab = 'terms' | 'privacy';

const TABS: { key: Tab; labelKey: string }[] = [
  { key: 'terms', labelKey: 'onboarding.tab_terms' },
  { key: 'privacy', labelKey: 'onboarding.tab_privacy' },
];

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return date.toLocaleDateString(currentLocale, {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export default function TermsScreen() {
  const router = useRouter();
  const { isRTL } = useLocale();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  useThemedStatusBar();
  const [tab, setTab] = useState<Tab>('terms');
  const align = textAlignStart();
  const tabBarDir = headerRowDirection(isRTL);

  const blocks = useMemo(
    () => (tab === 'terms' ? termsOfServiceBlocks() : privacyPolicyBlocks()),
    [tab],
  );

  /** Cover the status bar, then the same gap other headers use before the chip. */
  const headerTopPad =
    Math.max(insets.top, LEGAL_TAB_BAR.statusCover) + HEADER_BELOW_SAFE_AREA;
  // Keep text readable to the screen edge; end pad lets the last section scroll fully clear.
  const endPad = DOCUMENT_SCROLL_END_CLEARANCE + Math.max(insets.bottom, 16);

  return (
    <ListScrollLayout
      fadeKey={`auth-legal:${tab}`}
      edges={[]}
      backgroundColor={colors.surface}
      fadeColor={colors.surface}
      documentFade
      topFade
      bottomFade={false}
      contentGap={LIST_HEADER_CONTENT_GAP}
      contentBottomPadding={endPad}
      fadeBottomInset={0}
      chrome={
        <View style={[styles.header, { paddingTop: headerTopPad }]}>
          <View style={[styles.backRow, { direction: 'ltr', alignItems: isRTL ? 'flex-end' : 'flex-start' }]}>
            <HeaderIconButton
              onPress={() => router.back()}
              accessibilityLabel={t('petOnboarding.back')}
            >
              <Ionicons
                name={chevronBackIcon()}
                size={HEADER_ICON_BTN.iconSize}
                color={colors.primaryText}
              />
            </HeaderIconButton>
          </View>

          <View style={[styles.tabBar, tabBarDir]}>
            {TABS.map(({ key, labelKey }) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => setTab(key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {t(labelKey)}
                  </Text>
                  {active ? <View style={styles.tabIndicator} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      }
    >
      {({ paddingTop, paddingBottom, scrollMetricsProps }) => (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingTop, paddingBottom }]}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          automaticallyAdjustsScrollIndicatorInsets={false}
          onLayout={scrollMetricsProps.onLayout}
          onContentSizeChange={scrollMetricsProps.onContentSizeChange}
        >
          <View style={styles.shellLtr}>
            <Text style={[styles.docTitle, align]}>
              {tab === 'privacy' ? t('settings.privacy') : t('settings.terms')}
            </Text>
            <Text style={[styles.updated, align]}>
              {t('settings.last_updated')}: {formatUpdated(LEGAL_LAST_UPDATED_ISO)}
            </Text>
            <LegalBlocks blocks={blocks} />
          </View>
        </ScrollView>
      )}
    </ListScrollLayout>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    /** Flush with the top of the screen. */
    header: {
      backgroundColor: c.background,
    },
    /** `flex-start` follows the reading direction, so the chip flips in RTL. */
    backRow: {
      alignItems: 'flex-start',
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      paddingBottom: LEGAL_TAB_BAR.backRowGap,
    },
    tabBar: {},
    tab: {
      flex: 1,
      height: LEGAL_TAB_BAR.rowHeight,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
    },
    shellLtr: {
      direction: 'ltr',
      gap: 8,
    },
    /** Active half matches the page so it reads as the open tab. */
    tabActive: {
      backgroundColor: c.surface,
    },
    tabText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.tabInactiveText,
    },
    tabTextActive: {
      color: c.primaryText,
    },
    tabIndicator: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 2,
      backgroundColor: c.brand,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      gap: 8,
    },
    docTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    updated: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      marginBottom: 8,
    },
  });
