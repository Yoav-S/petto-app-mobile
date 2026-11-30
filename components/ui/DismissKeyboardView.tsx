import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';

/** Tap empty space to close the keyboard; children keep their own presses. */
export default function DismissKeyboardView({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessible={false}
      onPress={dismissKeyboard}
      style={[styles.fill, style]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
