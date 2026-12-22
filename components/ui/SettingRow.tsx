import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { Spacing, type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

interface SettingRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  onPress?: () => void;
  isExpanded?: boolean;
  children?: React.ReactNode;
  hideDivider?: boolean;
}

export default function SettingRow({ 
  icon, 
  label, 
  value, 
  onPress, 
  isExpanded, 
  children,
  hideDivider 
}: SettingRowProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const align = textAlignStart();
  return (
    <>
      <ListRowPressable
        style={[styles.container, rowDir]}
        onPress={onPress}
        disabled={!onPress}
      >
        <View style={[styles.left, rowDir]}>
          <Ionicons name={icon} size={20} color={colors.primaryText} />
          <Text style={[styles.label, align]}>{label}</Text>
        </View>
        <Text style={[styles.value, align]}>{value}</Text>
      </ListRowPressable>
      
      {isExpanded && children && (
        <View style={styles.expandedContent}>
          {children}
        </View>
      )}
      
      {!hideDivider && <View style={styles.divider} />}
    </>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  container: {
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  left: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  label: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    color: c.primaryText,
  },
  value: {
    fontFamily: 'Rubik-Regular',
    fontSize: 14,
    color: c.secondaryText,
  },
  expandedContent: {
    paddingHorizontal: Spacing.xs,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    width: '100%',
  },
});
