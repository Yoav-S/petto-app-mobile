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
import { t } from '@/i18n';

const BAR_HEIGHT = 44;

/**
 * iOS: native accessory bar with blue ✓ above every linked TextInput.
 * Android: Done chip floating just above the IME (covers number pads too).
 */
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

  if (Platform.OS === 'ios') {
    return (
      <InputAccessoryView nativeID={KEYBOARD_DONE_ACCESSORY_ID} backgroundColor={colors.panel}>
        <View style={[styles.bar, { borderTopColor: colors.border }]}>
          <View style={styles.flex} />
          <Pressable
            onPress={dismissKeyboard}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('pickers.done')}
            style={styles.doneHit}
          >
            <View style={[styles.doneCircle, { backgroundColor: colors.brand }]}>
              <Ionicons name="checkmark" size={22} color={colors.button.primaryText} />
            </View>
          </Pressable>
        </View>
      </InputAccessoryView>
    );
  }

  if (!open || keyboardOffset <= 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.androidHost,
        { bottom: keyboardOffset + 6 + Math.min(insets.bottom, 0) },
      ]}
    >
      <View style={styles.androidFabRow} pointerEvents="box-none">
        <Pressable
          onPress={dismissKeyboard}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('pickers.done')}
          style={[styles.androidDone, { backgroundColor: colors.brand }]}
        >
          <Text style={[styles.androidDoneLabel, { color: colors.button.primaryText }]}>
            {t('pickers.done')}
          </Text>
        </Pressable>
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
  flex: {
    flex: 1,
  },
  androidHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1000,
    elevation: 1000,
  },
  androidFabRow: {
    alignItems: 'flex-end',
    paddingHorizontal: 16,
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
  androidDone: {
    minHeight: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  androidDoneLabel: {
    fontFamily: 'Rubik-Medium',
    fontSize: 15,
    lineHeight: 20,
  },
});
