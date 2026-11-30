/**
 * Shared keyboard dismiss chrome for every TextInput in the app.
 * iOS links inputs via inputAccessoryViewID; Android uses the overlay bar.
 */
export const KEYBOARD_DONE_ACCESSORY_ID = 'ragly-keyboard-done';

/** Default props so return key is always Done (blue ✓), never Next/Enter/Go. */
export const KEYBOARD_DISMISS_INPUT_PROPS = {
  returnKeyType: 'done' as const,
  enterKeyHint: 'done' as const,
  blurOnSubmit: true,
  enablesReturnKeyAutomatically: false,
  inputAccessoryViewID: KEYBOARD_DONE_ACCESSORY_ID,
};
