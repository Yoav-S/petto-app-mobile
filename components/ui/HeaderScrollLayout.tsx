import React, { useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
  type Edge,
} from 'react-native-safe-area-context';
import {
  HEADER_CONTENT_GAP,
  HEADER_LAYOUT,
  HEADER_SCROLL_GAP,
  LIST_SCROLL_END_CLEARANCE,
  LIST_TOP_FADE_SOLID_STRIP,
  SCROLL_BOTTOM_FADE_GRADIENT,
  SCROLL_DOCUMENT_BOTTOM_FADE_GRADIENT,
  SCROLL_DOCUMENT_TOP_FADE_GRADIENT,
  SCROLL_LIST_BOTTOM_FADE_GRADIENT,
  SCROLL_LIST_TOP_FADE_GRADIENT,
  SCROLL_TOP_FADE_GRADIENT,
  listBottomFadeSolidAt,
  topFadeSolidAt,
} from '@/constants/layout';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useKeyboardOpen } from '@/components/ui/keyboardUtils';
import ScrollEdgeFades from '@/components/ui/ScrollEdgeFades';
import {
  ScrollFadeMetricsProvider,
  hasActiveScrollOverflow,
  useScrollFadeMetricsState,
} from '@/components/ui/scrollFadeMetrics';
import { useHeaderTopPadding } from '@/utils/headerLayout';

type FadeMode = 'document' | 'form' | 'scroll' | 'list';

/** Fade band heights per mode — 'list' matches the reminders / topics lists. */
function fadeHeights(mode: FadeMode): { top: number; bottom: number } {
  if (mode === 'document') {
    return {
      top: SCROLL_DOCUMENT_TOP_FADE_GRADIENT,
      bottom: SCROLL_DOCUMENT_BOTTOM_FADE_GRADIENT,
    };
  }
  if (mode === 'list') {
    return {
      top: SCROLL_LIST_TOP_FADE_GRADIENT,
      bottom: SCROLL_LIST_BOTTOM_FADE_GRADIENT,
    };
  }
  return { top: SCROLL_TOP_FADE_GRADIENT, bottom: SCROLL_BOTTOM_FADE_GRADIENT };
}

export interface HeaderScrollInsets {
  paddingTop: number;
  paddingBottom: number;
  /** Extra bottom padding so the last row clears the opaque tail of the fade. */
  fadeBottomInset: number;
  scrollMetricsProps: {
    onLayout: (e: import('react-native').LayoutChangeEvent) => void;
    onContentSizeChange: (w: number, h: number) => void;
  };
}

interface HeaderScrollLayoutProps {
  header: React.ReactNode;
  children: (insets: HeaderScrollInsets) => React.ReactNode;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  /** Only enable on ScrollView-based screens. */
  topFade?: boolean;
  bottomFade?: boolean;
  fadeColor?: string;
  fadeMode?: FadeMode;
  /** Scroll ends above a footer outside the layout — no home-indicator strip. */
  fadeAboveFooter?: boolean;
  /** Space from the bottom of the header chrome to the first content line. */
  contentGap?: number;
  /** Padding under the floating header. The header card’s own padding is separate. */
  chromePaddingBottom?: number;
}

export default function HeaderScrollLayout({
  header,
  children,
  edges = ['left', 'right'],
  style,
  topFade = false,
  bottomFade = false,
  fadeColor,
  fadeMode = 'form',
  fadeAboveFooter = false,
  contentGap = HEADER_CONTENT_GAP,
  chromePaddingBottom = HEADER_SCROLL_GAP,
}: HeaderScrollLayoutProps) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const headerTop = useHeaderTopPadding();
  /** ScreenHeader wrap bottom pad — seed so content does not jump from 0 → measured. */
  const SCREEN_HEADER_BOTTOM = 22;
  const [chromeHeight, setChromeHeight] = useState(
    () => headerTop + HEADER_LAYOUT.height + SCREEN_HEADER_BOTTOM + chromePaddingBottom,
  );
  const { metrics, reportViewport, reportContent, reportPinnedFooterOverflow } =
    useScrollFadeMetricsState();
  const hasOverflow = hasActiveScrollOverflow(metrics);
  const scrollActive = metrics.viewportHeight > 0;
  const showTopFade = topFade && chromeHeight > 0 && scrollActive;
  const showBottomFade =
    bottomFade &&
    chromeHeight > 0 &&
    (fadeMode === 'list' || (scrollActive && hasOverflow)) &&
    !keyboardOpen;
  const bands = fadeHeights(fadeMode);

  const paddingTop = chromeHeight + contentGap;
  const paddingBottom = Math.max(insets.bottom, 8);
  const fadeBottomInset = !bottomFade
    ? 0
    : fadeMode === 'document'
      ? SCROLL_BOTTOM_FADE_GRADIENT
      : fadeMode === 'list'
        ? LIST_SCROLL_END_CLEARANCE
        : 0;

  const fadeContext = useMemo(
    () => ({ reportViewport, reportContent, reportPinnedFooterOverflow }),
    [reportViewport, reportContent, reportPinnedFooterOverflow],
  );

  const scrollMetricsProps = useMemo(
    () => ({
      onLayout: (e: import('react-native').LayoutChangeEvent) => {
        reportViewport(e.nativeEvent.layout.height);
      },
      onContentSizeChange: (_w: number, h: number) => {
        reportContent(h);
      },
    }),
    [reportViewport, reportContent],
  );

  return (
    <SafeAreaView style={[styles.safeArea, style]} edges={edges}>
      <ScrollFadeMetricsProvider value={fadeContext}>
        <View style={styles.body}>
          <View style={styles.scrollSlot}>
            {children({
              paddingTop,
              paddingBottom,
              fadeBottomInset,
              scrollMetricsProps,
            })}
          </View>
          {(topFade || bottomFade) && chromeHeight > 0 ? (
            <ScrollEdgeFades
              scrollTop={chromeHeight}
              color={fadeColor}
              showTop={showTopFade}
              showBottom={showBottomFade}
              topHeight={bands.top}
              bottomHeight={bands.bottom}
              bottomSolidAt={
                fadeMode === 'list' ? listBottomFadeSolidAt(bands.bottom) : undefined
              }
              topSolidAt={
                fadeMode === 'list'
                  ? topFadeSolidAt(bands.top, LIST_TOP_FADE_SOLID_STRIP)
                  : undefined
              }
              ramp="linear"
              bottomInset={fadeAboveFooter ? 0 : undefined}
            />
          ) : null}
          <View
            style={[styles.chrome, { paddingBottom: chromePaddingBottom }]}
            onLayout={(e) => setChromeHeight(e.nativeEvent.layout.height)}
            pointerEvents="box-none"
          >
            {header}
          </View>
        </View>
      </ScrollFadeMetricsProvider>
    </SafeAreaView>
  );
}

interface HeaderScrollScreenProps {
  header: React.ReactNode;
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  edges?: Edge[];
  topFade?: boolean;
  bottomFade?: boolean;
  fadeColor?: string;
  fadeMode?: FadeMode;
  contentGap?: number;
  chromePaddingBottom?: number;
}

export function HeaderScrollScreen({
  header,
  children,
  contentContainerStyle,
  edges = ['left', 'right'],
  topFade = false,
  bottomFade = false,
  fadeColor,
  fadeMode = 'scroll',
  contentGap,
  chromePaddingBottom,
}: HeaderScrollScreenProps) {
  const colors = useColors();
  return (
    <HeaderScrollLayout
      header={header}
      edges={edges}
      topFade={topFade}
      bottomFade={bottomFade}
      fadeColor={fadeColor}
      fadeMode={fadeMode}
      contentGap={contentGap}
      chromePaddingBottom={chromePaddingBottom}
    >
      {({ paddingTop, paddingBottom, fadeBottomInset, scrollMetricsProps }) => (
        <ScrollView
          style={[stylesScroll.scroll, { backgroundColor: colors.background }]}
          contentContainerStyle={[
            {
              paddingTop,
              paddingBottom: paddingBottom + 16 + fadeBottomInset,
              backgroundColor: colors.background,
            },
            contentContainerStyle,
          ]}
          endFillColor={colors.background}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onLayout={scrollMetricsProps.onLayout}
          onContentSizeChange={scrollMetricsProps.onContentSizeChange}
        >
          {children}
        </ScrollView>
      )}
    </HeaderScrollLayout>
  );
}

const stylesScroll = StyleSheet.create({
  scroll: {
    flex: 1,
  },
});

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: c.background,
    },
    body: {
      flex: 1,
      position: 'relative',
      backgroundColor: c.background,
    },
    scrollSlot: {
      flex: 1,
      minHeight: 0,
      overflow: 'hidden',
      backgroundColor: c.background,
    },
    chrome: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 4,
      backgroundColor: c.background,
      paddingBottom: HEADER_SCROLL_GAP,
    },
  });

export { useScrollFadeReporter } from '@/components/ui/scrollFadeMetrics';
