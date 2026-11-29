import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { useThemedStyles } from '@/context/ThemeContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import {
  dismissKeyboard,
  useKeyboardBottomOffset,
  useKeyboardCoveredInset,
  KEYBOARD_DONE_BAR_HEIGHT,
} from '@/components/ui/keyboardUtils';
import { useScrollFadeReporter } from '@/components/ui/scrollFadeMetrics';
import SavingOverlay from '@/components/ui/SavingOverlay';
import {
  useKeyboardSaveAction,
  type KeyboardSaveAction,
} from '@/components/ui/keyboardSaveAction';

/** Figma sticky action bar — fixed metrics. */
const FOOTER = {
  padTop: 12,
  padH: PAGE_HORIZONTAL_PADDING,
  radius: 24,
  saveButtonHeight: PRIMARY_BUTTON.height,
  minBottom: 10,
  safeGap: 8,
  /** Floor only — the chip grows with longer localized labels. */
  doneButtonMinWidth: 100,
  doneButtonPadH: 16,
  doneButtonHeight: 40,
  doneSafeGap: 25,
} as const;

export interface HealthKeyboardFooterProps {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  fullWidth?: boolean;
  /** Primary filled button (default) or destructive text link pinned like Save. */
  tone?: 'primary' | 'destructive-text';
}

interface HealthKeyboardAvoidingViewProps {
  children: React.ReactNode;
  keyboardVerticalOffset?: number;
}

/** Plain flex shell — never lifts Save. */
export function HealthKeyboardAvoidingView({ children }: HealthKeyboardAvoidingViewProps) {
  const styles = useThemedStyles(makeStyles);
  return <View style={styles.avoiding}>{children}</View>;
}

export function healthSaveFooterHeight(safeBottom = 0): number {
  const bottom = Math.max(safeBottom, FOOTER.minBottom) + FOOTER.safeGap;
  return FOOTER.padTop + FOOTER.saveButtonHeight + bottom;
}

export function healthKeyboardScrollPadding(_scaleY = 1, safeBottom = 0): number {
  return healthSaveFooterHeight(safeBottom) + PAGE_HORIZONTAL_PADDING;
}

export function healthDoneScrollPadding(_scaleY = 1, safeBottom = 0): number {
  return FOOTER.doneButtonHeight + Math.max(safeBottom, 0) + FOOTER.doneSafeGap + PAGE_HORIZONTAL_PADDING;
}

/** @deprecated */
export function useHealthFormScrollPadding(): number {
  const keyboardHeight = useKeyboardBottomOffset();
  if (keyboardHeight <= 0) return 0;
  return keyboardHeight + KEYBOARD_DONE_BAR_HEIGHT;
}

/** @deprecated */
export function HealthFormFields({ children }: { children: React.ReactNode }) {
  return <View style={styles.fieldsGrow}>{children}</View>;
}

interface HealthFormScrollProps extends Pick<ScrollViewProps, 'onScroll' | 'scrollEventThrottle' | 'nestedScrollEnabled' | 'style' | 'scrollEnabled'> {
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.RefObject<ScrollView | null>;
}

/** Plain form scroll (no Save). */
export function HealthFormScroll({
  children,
  contentContainerStyle,
  scrollRef,
  onScroll,
  scrollEventThrottle,
  nestedScrollEnabled,
  style,
  scrollEnabled = true,
}: HealthFormScrollProps) {
  const scrollFade = useScrollFadeReporter();
  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.scroll, style]}
      contentContainerStyle={contentContainerStyle}
      keyboardShouldPersistTaps="always"
      keyboardDismissMode="none"
      showsVerticalScrollIndicator={false}
      scrollEnabled={scrollEnabled}
      bounces={scrollEnabled}
      overScrollMode={scrollEnabled ? 'auto' : 'never'}
      nestedScrollEnabled={nestedScrollEnabled}
      onScroll={onScroll}
      scrollEventThrottle={scrollEventThrottle}
      onLayout={(e) => scrollFade?.reportViewport(e.nativeEvent.layout.height)}
      onContentSizeChange={(_w, h) => scrollFade?.reportContent(h)}
    >
      {children}
    </ScrollView>
  );
}

interface HealthFormSaveScrollProps extends HealthFormScrollProps {
  /** Save pinned at the bottom of the screen. */
  footer?: HealthKeyboardFooterProps;
  /** Save lives on the bar above the keyboard instead of the bottom footer. */
  keyboardSave?: KeyboardSaveAction;
  fieldsStyle?: StyleProp<ViewStyle>;
  /** Keep the form still when the fields already fit. Scroll only if they don't. */
  fitScroll?: boolean;
}

/**
 * Save sticks to screen bottom.
 * Scroll room is measured against the real keyboard cover of the window so
 * max scroll parks the full Save above the IME (resize → ~0 extra; pan → exact).
 */
export function HealthFormSaveScroll({
  children,
  footer,
  keyboardSave,
  fieldsStyle,
  scrollRef,
  onScroll,
  scrollEventThrottle,
  scrollEnabled = true,
  fitScroll = false,
}: HealthFormSaveScrollProps) {
  useKeyboardSaveAction(keyboardSave);
  const coveredInset = useKeyboardCoveredInset();
  const insets = useSafeAreaInsets();
  const scrollFade = useScrollFadeReporter();
  const [viewportH, setViewportH] = useState(0);
  const [fieldsH, setFieldsH] = useState(0);
  const [footerH, setFooterH] = useState(0);
  const [scrollRoom, setScrollRoom] = useState(0);
  const scrollYRef = useRef(0);
  const localScrollRef = useRef<ScrollView>(null);
  const footerAnchorRef = useRef<View>(null);

  // Stable pad — toggling for keyboardOpen made Save jump on close.
  const footerPadBottom = footer
    ? Math.max(insets.bottom, FOOTER.minBottom) + FOOTER.safeGap
    : 0;

  const setScrollRef = useCallback(
    (node: ScrollView | null) => {
      localScrollRef.current = node;
      if (!scrollRef) return;
      if (typeof scrollRef === 'object' && scrollRef) {
        (scrollRef as React.MutableRefObject<ScrollView | null>).current = node;
      }
    },
    [scrollRef],
  );

  const onViewportLayout = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (h > 0 && h !== viewportH) setViewportH(h);
    scrollFade?.reportViewport(h);
  };

  useEffect(() => {
    if (viewportH <= 0) return;
    scrollFade?.reportPinnedFooterOverflow(fieldsH + footerH > viewportH + 8);
  }, [fieldsH, footerH, scrollFade, viewportH]);

  useEffect(() => {
    return () => scrollFade?.reportPinnedFooterOverflow(null);
  }, [scrollFade]);

  /**
   * Exact trailing extent so the full Save clears the keyboard.
   * Uses window cover (not raw IME height) so adjustResize does not double-count.
   */
  useEffect(() => {
    if (coveredInset <= 0) {
      setScrollRoom(0);
      return;
    }

    let cancelled = false;
    const clearGap = 8;
    const apply = () => {
      const anchor = footerAnchorRef.current;
      if (!anchor) {
        setScrollRoom(Math.max(0, coveredInset + clearGap - footerPadBottom));
        return;
      }
      anchor.measureInWindow((_x, y, _w, h) => {
        if (cancelled || !Number.isFinite(y) || !Number.isFinite(h) || h <= 0) return;
        const winH = Dimensions.get('window').height;
        const keyboardTop = winH - coveredInset;
        const footerBottom = y + h;
        const room = Math.max(
          0,
          Math.round(footerBottom + scrollYRef.current - keyboardTop + clearGap),
        );
        setScrollRoom(room);
      });
    };

    const t = setTimeout(apply, 32);
    const t2 = setTimeout(apply, 180);
    return () => {
      cancelled = true;
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [coveredInset, footerH, footerPadBottom, viewportH]);

  const prevCoveredRef = useRef(0);
  useEffect(() => {
    const opened = coveredInset > 0 && prevCoveredRef.current <= 0;
    prevCoveredRef.current = coveredInset;
    if (!opened || scrollRoom <= 0) return;
    const t = setTimeout(() => {
      localScrollRef.current?.scrollToEnd({ animated: true });
    }, 64);
    return () => clearTimeout(t);
  }, [coveredInset, scrollRoom]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollYRef.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [onScroll],
  );

  const keyboardOpen = coveredInset > 0;
  const contentOverflow =
    viewportH > 0 && fieldsH + footerH + scrollRoom > viewportH + 1;
  const canScroll =
    keyboardOpen || (fitScroll ? contentOverflow : scrollEnabled);

  return (
    <ScrollView
      ref={setScrollRef}
      style={styles.scroll}
      onLayout={onViewportLayout}
      contentContainerStyle={
        viewportH > 0 ? undefined : styles.scrollContentFallback
      }
      keyboardShouldPersistTaps="always"
      keyboardDismissMode="none"
      showsVerticalScrollIndicator={false}
      scrollEnabled={canScroll}
      bounces={false}
      alwaysBounceVertical={false}
      overScrollMode="never"
      automaticallyAdjustKeyboardInsets={false}
      onScroll={handleScroll}
      scrollEventThrottle={scrollEventThrottle ?? 16}
      onContentSizeChange={(_w, h) => scrollFade?.reportContent(h)}
    >
      <View
        style={[
          styles.bottomPinPanel,
          viewportH > 0 ? { minHeight: viewportH } : styles.scrollContentFallback,
        ]}
      >
        <View
          style={[styles.fieldsBlock, fieldsStyle]}
          onLayout={(e) => setFieldsH(e.nativeEvent.layout.height)}
        >
          {children}
        </View>
        {footer ? (
          <View
            ref={footerAnchorRef}
            collapsable={false}
            onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
          >
            <HealthKeyboardFooter {...footer} />
          </View>
        ) : (
          <View
            style={{
              height: keyboardSave
                ? insets.bottom + KEYBOARD_DONE_BAR_HEIGHT
                : Math.max(insets.bottom, FOOTER.minBottom) + FOOTER.safeGap,
            }}
          />
        )}
      </View>
      {scrollRoom > 0 ? <View style={{ height: scrollRoom }} /> : null}
      {keyboardSave ? <SavingOverlay visible={Boolean(keyboardSave.loading)} /> : null}
    </ScrollView>
  );
}

interface HealthFormScreenProps {
  children: React.ReactNode;
  footer?: HealthKeyboardFooterProps;
  keyboardSave?: KeyboardSaveAction;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.RefObject<ScrollView | null>;
  onScroll?: ScrollViewProps['onScroll'];
  scrollEventThrottle?: number;
  /** Top inset when header floats above scroll (from HeaderScrollLayout). */
  scrollInsetTop?: number;
}

export function HealthFormScreen({
  children,
  footer,
  keyboardSave,
  contentContainerStyle,
  scrollRef,
  onScroll,
  scrollEventThrottle,
  scrollInsetTop = 0,
}: HealthFormScreenProps) {
  const flat = StyleSheet.flatten(contentContainerStyle) ?? {};
  const baseTop = typeof flat.paddingTop === 'number' ? flat.paddingTop : 0;
  const fieldsStyle = scrollInsetTop
    ? { ...flat, paddingTop: scrollInsetTop + baseTop }
    : contentContainerStyle;

  return (
    <HealthKeyboardAvoidingView>
      <HealthFormSaveScroll
        footer={footer}
        keyboardSave={keyboardSave}
        fieldsStyle={fieldsStyle}
        scrollRef={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={scrollEventThrottle}
      >
        {children}
      </HealthFormSaveScroll>
    </HealthKeyboardAvoidingView>
  );
}

export function HealthKeyboardFooter({
  label,
  disabled = false,
  loading = false,
  onPress,
  fullWidth = true,
  tone = 'primary',
}: HealthKeyboardFooterProps) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { contentWidth } = useResponsiveLayout();

  const footerPadBottom = useMemo(
    () => Math.max(insets.bottom, FOOTER.minBottom) + FOOTER.safeGap,
    [insets.bottom],
  );

  const handlePress = () => {
    dismissKeyboard();
    onPress();
  };

  const busy = disabled || loading;

  if (tone === 'destructive-text') {
    return (
      <>
        <SavingOverlay visible={loading} />
        <View
          style={[
            styles.destructiveFooter,
            {
              paddingTop: FOOTER.padTop,
              paddingHorizontal: FOOTER.padH,
              paddingBottom: footerPadBottom,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.destructiveTextButton}
            onPress={handlePress}
            disabled={busy}
            activeOpacity={0.7}
          >
            <Text style={[styles.destructiveText, busy && styles.buttonTextDisabled]}>{label}</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  }

  if (!fullWidth) {
    return (
      <>
        <SavingOverlay visible={loading} />
        <View
          style={[
            styles.doneFooter,
            {
              paddingHorizontal: FOOTER.padH,
              paddingTop: FOOTER.padTop,
              paddingBottom: Math.max(insets.bottom, 0) + FOOTER.doneSafeGap,
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.doneButton,
              {
                minWidth: FOOTER.doneButtonMinWidth,
                minHeight: FOOTER.doneButtonHeight,
                paddingHorizontal: FOOTER.doneButtonPadH,
                borderRadius: PRIMARY_BUTTON.borderRadius,
              },
              busy && styles.buttonDisabled,
            ]}
            onPress={handlePress}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Text
              style={[styles.buttonText, busy && styles.buttonTextDisabled]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </TouchableOpacity>
        </View>
      </>
    );
  }

  return (
    <>
      <SavingOverlay visible={loading} />
      <View
        style={[
          styles.saveFooter,
          {
            paddingTop: FOOTER.padTop,
            paddingHorizontal: FOOTER.padH,
            paddingBottom: footerPadBottom,
            borderTopLeftRadius: FOOTER.radius,
            borderTopRightRadius: FOOTER.radius,
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.saveButton,
            {
              width: contentWidth,
              height: FOOTER.saveButtonHeight,
              borderRadius: PRIMARY_BUTTON.borderRadius,
              paddingVertical: PRIMARY_BUTTON.paddingVertical,
              paddingHorizontal: PRIMARY_BUTTON.paddingHorizontal,
              gap: PRIMARY_BUTTON.gap,
            },
            busy && styles.buttonDisabled,
          ]}
          onPress={handlePress}
          disabled={busy}
          activeOpacity={0.85}
        >
          <Text style={[styles.buttonText, busy && styles.buttonTextDisabled]}>{label}</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContentFallback: {
    flexGrow: 1,
  },
  bottomPinPanel: {
    width: '100%',
    justifyContent: 'space-between',
  },
  fieldsBlock: {
    width: '100%',
  },
  fieldsGrow: {
    flexGrow: 1,
    width: '100%',
  },
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  avoiding: {
    flex: 1,
    minHeight: 0,
  },
  saveFooter: {
    width: '100%',
    flexShrink: 0,
    backgroundColor: c.panel,
    alignItems: 'center',
    justifyContent: 'flex-start',
    shadowColor: '#1E1E1E',
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    boxShadow: '0px -1px 8px rgba(30, 30, 30, 0.060)',
    elevation: 6,
  },
  destructiveFooter: {
    width: '100%',
    flexShrink: 0,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  doneFooter: {
    width: '100%',
    flexShrink: 0,
    backgroundColor: 'transparent',
    alignItems: 'flex-end',
  },
  saveButton: {
    ...PRIMARY_BUTTON,
    backgroundColor: c.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButton: {
    backgroundColor: c.brand,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  buttonDisabled: {
    backgroundColor: c.button.disabledBg,
  },
  buttonText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    color: c.button.primaryText,
  },
  buttonTextDisabled: {
    color: c.button.disabledText,
  },
  destructiveTextButton: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 12,
  },
  destructiveText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    color: c.error,
  },
});
