import React, { forwardRef } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';
import { readingRTL, textStart } from '@/utils/rtl';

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
 * Shared TextInput — system Done / iOS blue ✓ for text fields (no custom bar).
 * Number / phone / decimal pads stay unchanged.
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

  const rtl = readingRTL();

  return (
    <TextInput
      ref={ref}
      {...rest}
      multiline={isMultiline}
      keyboardType={keyboardType}
      inputMode={inputMode}
      writingDirection={rest.writingDirection ?? (rtl ? 'rtl' : 'ltr')}
      textAlign={rest.textAlign ?? textStart()}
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
    />
  );
});

export default AppTextInput;
