import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useLocale } from '@/context/LocaleContext';
import { ltrLock, textAlignStart } from '@/utils/rtl';

/**
 * Form label that sits on the reading start edge.
 * Packs with flex so iOS still mirrors when Text textAlign is ignored.
 */
export default function StartLabel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  const { isRTL } = useLocale();
  return (
    <View
      style={[
        styles.row,
        ltrLock(),
        { justifyContent: isRTL ? 'flex-end' : 'flex-start' },
      ]}
    >
      <Text style={[style, textAlignStart()]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    alignSelf: 'stretch',
  },
});
