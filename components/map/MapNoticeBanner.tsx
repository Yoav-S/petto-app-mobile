import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CircleAlert, MapPin, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useColors } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, ltrLock, stretchTextStart, textAlignStart } from '@/utils/rtl';

export type MapNoticeKind = 'empty_nearby' | 'offline' | 'data_error' | 'location_denied';

export default function MapNoticeBanner({
  kind,
  title,
  body,
  action,
  onAction,
}: {
  kind: MapNoticeKind;
  title: string;
  body: string;
  action: string;
  onAction: () => void;
}) {
  const colors = useColors();
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const copyAlign = stretchTextStart();
  const titleAlign = textAlignStart();
  const indent = isRTL ? styles.indentRtl : styles.indentLtr;
  const Icon = ICONS[kind];

  return (
    <View
      style={[styles.banner, ltrLock(), { backgroundColor: colors.noticeBg }]}
      accessibilityRole="summary"
    >
      <View style={styles.copy}>
        <View style={[styles.titleRow, rowDir]}>
          <Icon size={16} color={colors.noticeTitle} strokeWidth={2} />
          <Text style={[styles.title, titleAlign, { color: colors.noticeTitle }]}>{title}</Text>
        </View>
        <Text style={[styles.body, indent, copyAlign, { color: colors.noticeBody }]}>{body}</Text>
      </View>
      <Pressable
        onPress={onAction}
        accessibilityRole="button"
        accessibilityLabel={action}
        hitSlop={8}
        style={[styles.actionHit, indent]}
      >
        <Text style={[styles.action, copyAlign, { color: colors.noticeTitle }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

const ICONS: Record<MapNoticeKind, LucideIcon> = {
  empty_nearby: CircleAlert,
  offline: WifiOff,
  data_error: CircleAlert,
  location_denied: MapPin,
};

const styles = StyleSheet.create({
  banner: {
    alignSelf: 'stretch',
    marginHorizontal: 20,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  copy: {
    gap: 0,
    width: '100%',
  },
  titleRow: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 20,
    includeFontPadding: false,
  },
  body: {
    fontFamily: 'Rubik-Regular',
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
  },
  indentLtr: {
    paddingLeft: 24,
  },
  indentRtl: {
    paddingRight: 24,
  },
  actionHit: {
    alignSelf: 'stretch',
  },
  action: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
  },
});
