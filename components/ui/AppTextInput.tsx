import React, { forwardRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

/** Shared TextInput wrapper — no keyboard accessory bar. */
const AppTextInput = forwardRef<TextInput, TextInputProps>(function AppTextInput(
  props,
  ref,
) {
  return <TextInput ref={ref} {...props} />;
});

export default AppTextInput;
