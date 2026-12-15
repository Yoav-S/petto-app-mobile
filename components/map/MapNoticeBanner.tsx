import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CircleAlert, MapPin, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export type MapNoticeKind = 'empty_nearby' | 'offline' | 'data_error' | 'location_denied';

/** Figma notice banner — fixed dark slate so it stays readable on the map in light and dark. */
const BANNER_BG = '#1F2937';
const TITLE = '#FFFFFF';
const BODY = '#F6F7F9';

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
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const copyAlign = textAlignStart();
  const Icon = ICONS[kind];

  return (
    <View style={styles.banner} accessibilityRole="summary">
      <View style={[styles.row, rowDir]}>
        <Icon size={16} color={TITLE} strokeWidth={2} />
        <View style={styles.copy}>
          <Text style={[styles.title, copyAlign]}>{title}</Text>
          <Text style={[styles.body, copyAlign]}>{body}</Text>
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={action}
            hitSlop={8}
            style={styles.actionHit}
          >
            <Text style={[styles.action, copyAlign]}>{action}</Text>
          </Pressable>
        </View>
      </View>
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
    marginHorizontal: 20,
    borderRadius: 12,
    backgroundColor: BANNER_BG,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  row: {
    alignItems: 'flex-start',
    gap: 8,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 0,
  },
  title: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 20,
    color: TITLE,
    includeFontPadding: false,
  },
  body: {
    marginTop: 0,
    fontFamily: 'Rubik-Regular',
    fontSize: 12,
    lineHeight: 16,
    color: BODY,
    includeFontPadding: false,
  },
  actionHit: {
    marginTop: 12,
    alignSelf: 'stretch',
  },
  action: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: TITLE,
    includeFontPadding: false,
  },
});
