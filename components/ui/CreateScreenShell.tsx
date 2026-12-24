import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/context/ThemeContext';
import { ltrLock } from '@/utils/rtl';

/** Root of a create screen. */
export default function CreateScreenShell({ children }: { children: React.ReactNode }) {
  const colors = useColors();

  return (
    <View style={[styles.fill, ltrLock(), { backgroundColor: colors.background }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
