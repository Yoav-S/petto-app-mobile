import React, { forwardRef } from 'react';
import {
  Platform,
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import {
  KEYBOARD_DISMISS_INPUT_PROPS,
  KEYBOARD_DONE_ACCESSORY_ID,
} from '@/constants/keyboard';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

/** Pads with no system return key — still get the accessory / Done chrome. */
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
 * Every field in the app:
 * - iOS: linked to blue ✓ InputAccessoryView
 * - Android: return key Done + floating Done chip (via KeyboardDoneAccessory)
 * - Multiline: blurAndSubmit so Done dismisses instead of inserting a newline
 */
const AppTextInput = forwardRef<TextInput, TextInputProps>(function AppTextInput(
  {
    multiline = false,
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
  const accessoryId =
    Platform.OS === 'ios'
      ? (inputAccessoryViewID ?? KEYBOARD_DONE_ACCESSORY_ID)
      : inputAccessoryViewID;

  return (
    <TextInput
      ref={ref}
      {...rest}
      multiline={multiline}
      keyboardType={keyboardType}
      inputMode={inputMode}
      returnKeyType={
        numericOnly ? returnKeyType : (returnKeyType ?? KEYBOARD_DISMISS_INPUT_PROPS.returnKeyType)
      }
      enterKeyHint={
        numericOnly ? enterKeyHint : (enterKeyHint ?? KEYBOARD_DISMISS_INPUT_PROPS.enterKeyHint)
      }
      blurOnSubmit={
        numericOnly
          ? blurOnSubmit
          : (blurOnSubmit ?? KEYBOARD_DISMISS_INPUT_PROPS.blurOnSubmit)
      }
      submitBehavior={
        numericOnly ? submitBehavior : (submitBehavior ?? 'blurAndSubmit')
      }
      enablesReturnKeyAutomatically={
        enablesReturnKeyAutomatically ??
        KEYBOARD_DISMISS_INPUT_PROPS.enablesReturnKeyAutomatically
      }
      onSubmitEditing={
        onSubmitEditing ??
        (!numericOnly
          ? () => {
              dismissKeyboard();
            }
          : undefined)
      }
      {...(accessoryId ? { inputAccessoryViewID: accessoryId } : null)}
    />
  );
});

export default AppTextInput;
