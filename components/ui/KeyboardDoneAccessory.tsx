import React from 'react';
import {
  InputAccessoryView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  KEYBOARD_DONE_ACCESSORY_ID,
  KEYBOARD_DONE_IOS_BLUE,
} from '@/constants/keyboard';
import {
  dismissKeyboard,
  useKeyboardCoveredInset,
  useKeyboardOpen,
} from '@/components/ui/keyboardUtils';
import { useColors } from '@/context/ThemeContext';
import { t } from '@/i18n';

const BAR_HEIGHT = 44;

/**
 * Same dismiss control on every keyboard:
 * - iOS: blue ✓ accessory above the IME (works for text + number pads)
 * - Android: Done chip above the IME (works when the pad has no return key)
 */
export default function KeyboardDoneAccessory() {
  const colors = useColors();
  const covered = useKeyboardCoveredInset();
  const keyboardOpen = useKeyboardOpen();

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
            <View style={[styles.doneCircle, { backgroundColor: KEYBOARD_DONE_IOS_BLUE }]}>
              <Ionicons name="checkmark" size={22} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>
      </InputAccessoryView>
    );
  }

  if (!keyboardOpen) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.androidHost, { bottom: Math.max(0, covered) + 8 }]}
    >
      <View style={styles.androidFabRow} pointerEvents="box-none">
        <Pressable
          onPress={dismissKeyboard}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('pickers.done')}
          style={[styles.androidDone, { backgroundColor: KEYBOARD_DONE_IOS_BLUE }]}
        >
          <Text style={styles.androidDoneLabel}>{t('pickers.done')}</Text>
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
  flex: { flex: 1 },
  androidHost: {
    ...StyleSheet.absoluteFillObject,
    top: undefined,
    zIndex: 9999,
    elevation: 9999,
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
    paddingHorizontal: 18,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  androidDoneLabel: {
    fontFamily: 'Rubik-Medium',
    fontSize: 15,
    lineHeight: 20,
    color: '#FFFFFF',
  },
});
