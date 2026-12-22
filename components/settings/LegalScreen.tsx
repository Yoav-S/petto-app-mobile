import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { t, currentLocale } from '@/i18n';
import SettingsHeader from '@/components/settings/SettingsHeader';
import ListScrollLayout from '@/components/ui/ListScrollLayout';
import {
  DOCUMENT_CONTENT_TOP_NUDGE,
  DOCUMENT_SCROLL_END_CLEARANCE,
  PAGE_HORIZONTAL_PADDING,
} from '@/constants/layout';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export type LegalBlock = {
  type: 'heading' | 'subheading' | 'body' | 'bullet';
  text: string;
};

/** Document body shared by the settings screens and the welcome terms screen. */
export function LegalBlocks({ blocks }: { blocks: LegalBlock[] }) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeBlockStyles);
  const align = textAlignStart();
  const rowDir = headerRowDirection(isRTL);

  return (
    // Physical LTR shell + start align — iOS gets one mirror; Android is not double-flipped.
    <View style={styles.shellLtr}>
      {blocks.map((block, index) => {
        const afterList = index > 0 && blocks[index - 1].type === 'bullet' && block.type !== 'bullet';
        if (block.type === 'heading') {
          return (
            <Text key={index} style={[styles.heading, align]}>
              {block.text}
            </Text>
          );
        }
        if (block.type === 'subheading') {
          return (
            <Text key={index} style={[styles.subheading, align]}>
              {block.text}
            </Text>
          );
        }
        if (block.type === 'bullet') {
          return (
            <View key={index} style={[styles.bulletRow, rowDir]}>
              <Text style={[styles.bulletDot, align]}>{'\u2022'}</Text>
              <Text style={[styles.paragraph, styles.bulletText, align]}>{block.text}</Text>
            </View>
          );
        }
        return (
          <Text
            key={index}
            style={[styles.paragraph, styles.body, afterList && styles.afterList, align]}
          >
            {block.text}
          </Text>
        );
      })}
    </View>
  );
}

interface LegalScreenProps {
  title: string;
  /** ISO date of the last content update — rendered localized (month + year). */
  lastUpdatedISO: string;
  blocks: LegalBlock[];
}

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return date.toLocaleDateString(currentLocale, { month: 'long', year: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 7);
  }
}

export default function LegalScreen({ title, lastUpdatedISO, blocks }: LegalScreenProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const align = textAlignStart();
  // No bottom fade cover — last lines stay readable to the screen edge.
  // Extra end pad so you can scroll the final paragraph fully into view.
  const endPad = DOCUMENT_SCROLL_END_CLEARANCE + Math.max(insets.bottom, 16);

  return (
    <ListScrollLayout
      fadeKey={`legal:${title}`}
      edges={[]}
      fadeColor={colors.surface}
      chrome={
        <View>
          <SettingsHeader title={title} rounded />
          <View style={styles.headerGap} />
        </View>
      }
      documentFade
      topFade={false}
      bottomFade={false}
      contentGap={22 - DOCUMENT_CONTENT_TOP_NUDGE}
      contentBottomPadding={endPad}
      fadeBottomInset={0}
    >
      {({ paddingTop, paddingBottom, scrollMetricsProps }) => (
        <View style={styles.sheet}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, styles.shellLtr, { paddingTop, paddingBottom }]}
            showsVerticalScrollIndicator={false}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            automaticallyAdjustsScrollIndicatorInsets={false}
            onLayout={scrollMetricsProps.onLayout}
            onContentSizeChange={scrollMetricsProps.onContentSizeChange}
          >
          <Text style={[styles.docTitle, align]}>{title}</Text>
          <Text style={[styles.updated, align]}>
            {t('settings.last_updated')}: {formatUpdated(lastUpdatedISO)}
          </Text>
          <LegalBlocks blocks={blocks} />
          </ScrollView>
        </View>
      )}
    </ListScrollLayout>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    headerGap: {
      height: 4,
    },
    sheet: {
      flex: 1,
      backgroundColor: c.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: 'hidden',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      gap: 8,
    },
    shellLtr: {
      direction: 'ltr',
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

const makeBlockStyles = (c: ThemeColors) =>
  StyleSheet.create({
    shellLtr: {
      direction: 'ltr',
    },
    heading: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 22,
      color: c.primaryText,
      marginTop: 16,
      marginBottom: 8,
    },
    subheading: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
      marginTop: 8,
      marginBottom: 6,
    },
    paragraph: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 22,
      color: c.primaryText,
    },
    body: {
      marginBottom: 10,
    },
    afterList: {
      marginTop: 6,
    },
    bulletRow: {
      alignItems: 'flex-start',
      marginBottom: 4,
      paddingHorizontal: 4,
    },
    bulletDot: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 22,
      color: c.secondaryText,
      width: 14,
    },
    bulletText: {
      flex: 1,
    },
  });
