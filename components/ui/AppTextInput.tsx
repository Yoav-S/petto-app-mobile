import React, { forwardRef } from 'react';
import {
  Platform,
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { KEYBOARD_DONE_ACCESSORY_ID } from '@/constants/keyboard';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

function isNumericOnlyKeyboard(
  keyboardType?: KeyboardTypeOptions,
  inputMode?: TextInputProps['inputMode'],
): boolean {
  if (
    keyboardType === 'number-pad' ||
    keyboardType === 'phone-pad' ||
    keyboardType === 'decimal-pad' ||
    keyboardType === 'numeric'
  ) {
    return true;
  }
  return inputMode === 'numeric' || inputMode === 'decimal' || inputMode === 'tel';
}

/**
 * Every field gets the same dismiss chrome:
 * - iOS: blue ✓ InputAccessoryView (all keyboards, including number pads)
 * - Android: Done return key when available + floating Done chip for every IME
 */
const AppTextInput = forwardRef<TextInput, TextInputProps>(function AppTextInput(
  {
    multiline: _multiline,
    keyboardType,
    inputMode,
    returnKeyType,
    enterKeyHint,
    blurOnSubmit,
    onSubmitEditing,
    submitBehavior,
    inputAccessoryViewID,
    enablesReturnKeyAutomatically,
    ...rest
  },
  ref,
) {
  const numericOnly = isNumericOnlyKeyboard(keyboardType, inputMode);

  return (
    <TextInput
      ref={ref}
      {...rest}
      // Always one line — iOS only draws the built-in blue ✓ on single-line fields.
      multiline={false}
      keyboardType={keyboardType}
      inputMode={inputMode}
      // Same Done return key on every non-number pad.
      returnKeyType={numericOnly ? returnKeyType : (returnKeyType ?? 'done')}
      enterKeyHint={numericOnly ? enterKeyHint : (enterKeyHint ?? 'done')}
      blurOnSubmit={numericOnly ? blurOnSubmit : (blurOnSubmit ?? true)}
      submitBehavior={numericOnly ? submitBehavior : (submitBehavior ?? 'blurAndSubmit')}
      enablesReturnKeyAutomatically={enablesReturnKeyAutomatically ?? false}
      onSubmitEditing={
        onSubmitEditing ??
        (!numericOnly
          ? () => {
              dismissKeyboard();
            }
          : undefined)
      }
      {...(Platform.OS === 'ios'
        ? { inputAccessoryViewID: inputAccessoryViewID ?? KEYBOARD_DONE_ACCESSORY_ID }
        : null)}
    />
  );
});

export default AppTextInput;
