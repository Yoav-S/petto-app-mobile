import React, { forwardRef } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

/** Pads with no system return / Done key — leave them alone. */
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
 * Shared TextInput:
 * - one-line text → Done / ✓ (dismisses keyboard)
 * - multiline → Return (new line)
 * - number / phone / decimal pads → unchanged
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
    ...rest
  },
  ref,
) {
  const numericOnly = isNumericOnlyKeyboard(keyboardType, inputMode);
  const isMultiline = Boolean(multiline);

  const resolvedReturnKeyType =
    returnKeyType ??
    (numericOnly || isMultiline ? undefined : 'done');
  const resolvedEnterKeyHint =
    enterKeyHint ??
    (numericOnly || isMultiline ? undefined : 'done');
  const resolvedBlurOnSubmit = blurOnSubmit ?? (!isMultiline && !numericOnly);
  const resolvedOnSubmitEditing =
    onSubmitEditing ??
    (!isMultiline && !numericOnly
      ? () => {
          dismissKeyboard();
        }
      : undefined);

  return (
    <TextInput
      ref={ref}
      multiline={multiline}
      keyboardType={keyboardType}
      inputMode={inputMode}
      returnKeyType={resolvedReturnKeyType}
      enterKeyHint={resolvedEnterKeyHint}
      blurOnSubmit={resolvedBlurOnSubmit}
      onSubmitEditing={resolvedOnSubmitEditing}
      {...rest}
    />
  );
});

export default AppTextInput;
