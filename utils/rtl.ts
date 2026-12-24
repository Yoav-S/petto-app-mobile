import { type FlexAlignType, type TextStyle, type ViewStyle } from 'react-native';
import { isRTL } from '@/i18n';
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * App reading direction from the active locale (not I18nManager.forceRTL).
 * Root View `direction` mirrors Yoga; these helpers mirror icons/text.
 */
export function readingRTL(): boolean {
  return isRTL;
}

/** Back control: points toward the "start" edge. */
export function chevronBackIcon(): IconName {
  return readingRTL() ? 'chevron-forward' : 'chevron-back';
}

/** Forward / disclosure: points toward the "end" edge. */
export function chevronForwardIcon(): IconName {
  return readingRTL() ? 'chevron-back' : 'chevron-forward';
}

/**
 * Physical textAlign for the start edge.
 * Native left/right swap is disabled — map explicitly from locale RTL.
 */
export function textStart(): 'left' | 'right' {
  return readingRTL() ? 'right' : 'left';
}

/** Physical textAlign for the end edge. */
export function textEnd(): 'left' | 'right' {
  return readingRTL() ? 'left' : 'right';
}

/** Paragraph alignment + writing direction for locale-aware copy. */
export function textAlignStart(): Pick<TextStyle, 'textAlign' | 'writingDirection'> {
  return {
    textAlign: textStart(),
    writingDirection: readingRTL() ? 'rtl' : 'ltr',
  };
}

/**
 * Full-width label/value alignment. textAlign does nothing on iOS or Android
 * unless the text node actually spans the row.
 */
export function stretchTextStart(): TextStyle {
  return {
    ...textAlignStart(),
    alignSelf: 'stretch',
    width: '100%',
  };
}

/** Full-width input alignment. A shrink-wrapped field stays on the physical left. */
export function inputStart(): TextStyle {
  return {
    ...textAlignStart(),
    alignSelf: 'stretch',
    width: '100%',
  };
}

/** Keep absolute left/right physical on both platforms. */
export function ltrLock(): ViewStyle {
  return { direction: 'ltr' };
}

/**
 * Horizontal row that must match on iOS and Android.
 * Forces physical LTR + row-reverse in Hebrew — do not rely on root
 * `direction: rtl` alone (iOS often leaves rows LTR or splits flexGrow children).
 */
export function headerRowDirection(rtl: boolean = readingRTL()): ViewStyle {
  return {
    direction: 'ltr',
    flexDirection: rtl ? 'row-reverse' : 'row',
  };
}

/** Root `direction` for RN Modal trees (they do not inherit LocaleProvider). */
export function modalDirection(rtl: boolean = readingRTL()): ViewStyle {
  return { direction: rtl ? 'rtl' : 'ltr' };
}

/**
 * Logical flex alignment. With root View `direction`, Yoga already mirrors
 * `flex-start` / `flex-end` — do not invert again.
 */
export function flexStart(): FlexAlignType {
  return 'flex-start';
}

export function flexEnd(): FlexAlignType {
  return 'flex-end';
}
