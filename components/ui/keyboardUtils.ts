import { useEffect, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  type KeyboardEvent,
} from 'react-native';

/**
 * Clearance above the IME for the focused field.
 * iOS InputAccessoryView is ~44px; Android floating ✓ sits just above the IME.
 */
export const KEYBOARD_DONE_BAR_HEIGHT = Platform.OS === 'ios' ? 44 : 40;

export function dismissKeyboard(): void {
  Keyboard.dismiss();
}

function keyboardShowEvent(): 'keyboardWillShow' | 'keyboardDidShow' {
  return Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
}

function keyboardHideEvent(): 'keyboardDidHide' {
  // didHide only — willHide zeros padding while the keyboard is still
  // animating down and makes content jump the wrong way.
  return 'keyboardDidHide';
}

function keyboardFrameEvent():
  | 'keyboardWillChangeFrame'
  | 'keyboardDidChangeFrame'
  | 'keyboardDidShow' {
  // iOS: willChangeFrame tracks the animation. Android 11+: didChangeFrame
  // reports height as the IME moves; older Android falls back to didShow.
  if (Platform.OS === 'ios') return 'keyboardWillChangeFrame';
  return 'keyboardDidChangeFrame';
}

/** How much of the current RN window bottom is still covered by the IME. */
function coveredInsetFromEvent(e: KeyboardEvent): number {
  const winH = Dimensions.get('window').height;
  const screenH = Dimensions.get('screen').height;
  const kbH = Math.max(0, Math.round(e.endCoordinates?.height ?? 0));
  const screenY = e.endCoordinates?.screenY;
  const fromWindow =
    typeof screenY === 'number' ? Math.max(0, Math.round(winH - screenY)) : kbH;

  // Edge-to-edge Android often leaves window height alone while screenY looks
  // like a successful resize. If the window did not actually shrink, use IME height.
  if (Platform.OS === 'android' && kbH > 0 && fromWindow < kbH * 0.5) {
    const windowShrunk = winH < screenH - 80;
    return windowShrunk ? fromWindow : kbH;
  }

  return fromWindow;
}

function offsetFromEvent(e: KeyboardEvent): number {
  const kbH = Math.round(e.endCoordinates?.height ?? 0);
  if (Platform.OS === 'android') {
    // Full IME height — callers that need "what's still covering the window"
    // after adjustResize should use useKeyboardCoveredInset instead.
    return Math.max(0, kbH);
  }
  return coveredInsetFromEvent(e);
}

/** Whether the software keyboard is open. Hide waits for didHide so layout does not snap early. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(keyboardShowEvent(), () => setOpen(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return open;
}

/**
 * Keyboard lift for in-app scroll/focus.
 * iOS listens to willChangeFrame so padding moves with the keyboard animation.
 * Android: reported keyboard height (scroll math stays separate from Done overlay).
 */
export function useKeyboardBottomOffset(): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const onFrame = (e: KeyboardEvent) => setOffset(offsetFromEvent(e));
    const onHide = () => setOffset(0);

    const frameSub = Keyboard.addListener(keyboardFrameEvent(), onFrame);
    // Older Android may not emit didChangeFrame — keep didShow as a seed.
    const showSub =
      Platform.OS === 'android'
        ? Keyboard.addListener('keyboardDidShow', onFrame)
        : null;
    const hideSub = Keyboard.addListener(keyboardHideEvent(), onHide);
    return () => {
      frameSub.remove();
      showSub?.remove();
      hideSub.remove();
    };
  }, []);

  return offset;
}

/**
 * Inset still covering the bottom of the *current* window.
 * adjustResize → ~0 (window already shrunk). pan / edge-to-edge miss → full cover.
 * Use this to lift sticky footers or size scroll room — never double-count resize.
 */
export function useKeyboardCoveredInset(): number {
  const [covered, setCovered] = useState(0);

  useEffect(() => {
    const onFrame = (e: KeyboardEvent) => setCovered(coveredInsetFromEvent(e));
    const onHide = () => setCovered(0);

    const frameSub = Keyboard.addListener(keyboardFrameEvent(), onFrame);
    const showSub =
      Platform.OS === 'android'
        ? Keyboard.addListener('keyboardDidShow', onFrame)
        : null;
    const hideSub = Keyboard.addListener(keyboardHideEvent(), onHide);
    return () => {
      frameSub.remove();
      showSub?.remove();
      hideSub.remove();
    };
  }, []);

  return covered;
}

/**
 * True when adjustResize already shrunk the RN window (scroll must not add
 * keyboard height again).
 */
export function useKeyboardWindowResized(): boolean {
  const [resized, setResized] = useState(false);

  useEffect(() => {
    const onShow = (e: KeyboardEvent) => {
      if (Platform.OS !== 'android') {
        setResized(false);
        return;
      }
      const kbH = Math.round(e.endCoordinates?.height ?? 0);
      const covered = coveredInsetFromEvent(e);
      setResized(kbH > 0 && covered < kbH * 0.5);
    };
    const onHide = () => setResized(false);

    const showSub = Keyboard.addListener('keyboardDidShow', onShow);
    const hideSub = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return resized;
}
