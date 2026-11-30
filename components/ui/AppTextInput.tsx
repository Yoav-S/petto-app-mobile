import React, { forwardRef } from 'react';
import { Platform, TextInput, type TextInputProps } from 'react-native';
import { KEYBOARD_DISMISS_INPUT_PROPS } from '@/constants/keyboard';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

/**
 * App-wide TextInput defaults: Done return key + accessory Done bar,
 * submit dismisses the keyboard unless the caller overrides onSubmitEditing.
 */
const AppTextInput = forwardRef<TextInput, TextInputProps>(function AppTextInput(
  {
    onSubmitEditing,
    returnKeyType,
    enterKeyHint,
    blurOnSubmit,
    enablesReturnKeyAutomatically,
    inputAccessoryViewID,
    submitBehavior,
    multiline,
    ...rest
  },
  ref,
) {
  const isMultiline = Boolean(multiline);
  const accessoryId =
    Platform.OS === 'ios'
      ? (inputAccessoryViewID ?? KEYBOARD_DISMISS_INPUT_PROPS.inputAccessoryViewID)
      : undefined;

  return (
    <TextInput
      ref={ref}
      {...rest}
      multiline={multiline}
      returnKeyType={returnKeyType ?? KEYBOARD_DISMISS_INPUT_PROPS.returnKeyType}
      enterKeyHint={enterKeyHint ?? KEYBOARD_DISMISS_INPUT_PROPS.enterKeyHint}
      // Multiline: Done bar dismisses; return inserts a newline unless overridden.
      blurOnSubmit={
        blurOnSubmit ?? (isMultiline ? false : KEYBOARD_DISMISS_INPUT_PROPS.blurOnSubmit)
      }
      enablesReturnKeyAutomatically={
        enablesReturnKeyAutomatically ??
        KEYBOARD_DISMISS_INPUT_PROPS.enablesReturnKeyAutomatically
      }
      {...(accessoryId ? { inputAccessoryViewID: accessoryId } : null)}
      submitBehavior={submitBehavior}
      onSubmitEditing={onSubmitEditing ?? (() => dismissKeyboard())}
    />
  );
});

export default AppTextInput;
