import React, { forwardRef } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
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
 * Shared TextInput — no custom accessory bar, no forced iOS blue ✓ / Done key.
 * Single-line: Return dismisses. Multiline: Return inserts a newline unless overridden.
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
  const isMultiline = Boolean(multiline);

  return (
    <TextInput
      ref={ref}
      {...rest}
      multiline={isMultiline}
      keyboardType={keyboardType}
      inputMode={inputMode}
      returnKeyType={returnKeyType}
      enterKeyHint={enterKeyHint}
      blurOnSubmit={
        blurOnSubmit ?? (!numericOnly && !isMultiline ? true : undefined)
      }
      submitBehavior={
        submitBehavior ??
        (!numericOnly && !isMultiline ? 'blurAndSubmit' : undefined)
      }
      enablesReturnKeyAutomatically={enablesReturnKeyAutomatically}
      onSubmitEditing={
        onSubmitEditing ??
        (!numericOnly && !isMultiline
          ? () => {
              dismissKeyboard();
            }
          : undefined)
      }
    />
  );
});

export default AppTextInput;
