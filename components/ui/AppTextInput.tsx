import React, { forwardRef } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

/** Number pads have no return key — leave them to the OS. */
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
 * System keyboard dismiss only (no custom accessory bar):
 * - iOS / Android text fields → return key Done (blue ✓ / Done on the IME)
 * - Multiline → blurAndSubmit so that key dismisses instead of newline
 * - Number / phone / decimal pads unchanged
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
    enablesReturnKeyAutomatically,
    ...rest
  },
  ref,
) {
  const numericOnly = isNumericOnlyKeyboard(keyboardType, inputMode);

  if (numericOnly) {
    return (
      <TextInput
        ref={ref}
        {...rest}
        multiline={multiline}
        keyboardType={keyboardType}
        inputMode={inputMode}
        returnKeyType={returnKeyType}
        enterKeyHint={enterKeyHint}
        blurOnSubmit={blurOnSubmit}
        onSubmitEditing={onSubmitEditing}
        submitBehavior={submitBehavior}
        enablesReturnKeyAutomatically={enablesReturnKeyAutomatically}
      />
    );
  }

  return (
    <TextInput
      ref={ref}
      {...rest}
      multiline={multiline}
      keyboardType={keyboardType}
      inputMode={inputMode}
      returnKeyType={returnKeyType ?? 'done'}
      enterKeyHint={enterKeyHint ?? 'done'}
      blurOnSubmit={blurOnSubmit ?? true}
      submitBehavior={submitBehavior ?? 'blurAndSubmit'}
      enablesReturnKeyAutomatically={enablesReturnKeyAutomatically ?? false}
      onSubmitEditing={
        onSubmitEditing ??
        (() => {
          dismissKeyboard();
        })
      }
    />
  );
});

export default AppTextInput;
