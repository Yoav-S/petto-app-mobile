import { isRTL } from '@/i18n';

/** Regular navigation: the new screen enters from the side (mirrored in RTL). */
export function sideAnimation(): 'slide_from_left' | 'slide_from_right' {
  return isRTL ? 'slide_from_left' : 'slide_from_right';
}

/** @deprecated Prefer sideAnimation() so locale flips update mid-session. */
export const SIDE_ANIMATION = sideAnimation();

/**
 * Create screens (add reminder / vaccine / topic / note / pet) slide up from
 * the bottom with the platform's native animation.
 * - iOS: a real full-screen modal (cover vertical). Focusing the input as it
 *   presents makes UIKit animate the keyboard together with the modal.
 * - Android: native slide_from_bottom (fixed 400ms); useDeferredFocus times
 *   the IME to it.
 */
export const CREATE_SCREEN_OPTIONS = {
  presentation: 'fullScreenModal',
  animation: 'slide_from_bottom',
  gestureEnabled: false,
} as const;
