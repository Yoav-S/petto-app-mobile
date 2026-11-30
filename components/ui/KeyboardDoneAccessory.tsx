import React, { useEffect, useState } from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KEYBOARD_DONE_ACCESSORY_ID } from '@/constants/keyboard';
import { dismissKeyboard, useKeyboardBottomOffset } from '@/components/ui/keyboardUtils';
import { useColors } from '@/context/ThemeContext';

const BAR_HEIGHT = 44;

/** Native iOS accessory + Android overlay: blue ✓ closes the keyboard everywhere. */
export default function KeyboardDoneAccessory() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboardOffset = useKeyboardBottomOffset();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setOpen(true),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const doneButton = (
    <Pressable
      onPress={dismissKeyboard}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Done"
      style={styles.doneHit}
    >
      <View style={[styles.doneCircle, { backgroundColor: colors.brand }]}>
        <Ionicons name="checkmark" size={22} color={colors.button.primaryText} />
      </View>
    </Pressable>
  );

  if (Platform.OS === 'ios') {
    return (
      <InputAccessoryView nativeID={KEYBOARD_DONE_ACCESSORY_ID} backgroundColor={colors.panel}>
        <View style={[styles.bar, { borderTopColor: colors.border }]}>
          <Text style={[styles.hint, { color: colors.secondaryText }]}> </Text>
          {doneButton}
        </View>
      </InputAccessoryView>
    );
  }

  // Android: float a compact blue ✓ just above the IME (number pads have no return key).
  if (!open || keyboardOffset <= 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.androidHost, { bottom: keyboardOffset + 6 + Math.min(insets.bottom, 0) }]}
    >
      <View style={styles.androidFabRow} pointerEvents="box-none">
        {doneButton}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: BAR_HEIGHT,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  androidHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1000,
  },
  androidFabRow: {
    alignItems: 'flex-end',
    paddingHorizontal: 16,
  },
  hint: {
    flex: 1,
  },
  doneHit: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  doneCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
