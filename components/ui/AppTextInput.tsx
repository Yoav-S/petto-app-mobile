import React, { forwardRef } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

/** Pads with no system return / Done key — leave layout as-is. */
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
 * Shared TextInput for the whole app.
 * - Text fields (one-line + multiline, email, etc.) → Done / ✓, dismisses keyboard
 * - Number / phone / decimal pads → unchanged (no fake return key)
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
      // Multiline would otherwise insert a newline instead of Done / ✓.
      submitBehavior={submitBehavior ?? 'blurAndSubmit'}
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
