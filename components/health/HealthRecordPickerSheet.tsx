import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import BottomSheetModal from '@/components/ui/BottomSheetModal';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import HeaderIconButton from '@/components/ui/HeaderIconButton';
import { t } from '@/i18n';
import type { Journal } from '@/types/api';
import { chevronForwardIcon, headerRowDirection, textAlignStart } from '@/utils/rtl';

interface HealthRecordPickerSheetProps {
  visible: boolean;
  records: Journal[];
  onClose: () => void;
  onSelect: (record: Journal) => void;
}

/** Bottom sheet to pick which health record a new note belongs to. */
export default function HealthRecordPickerSheet({
  visible,
  records,
  onClose,
  onSelect,
}: HealthRecordPickerSheetProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const align = textAlignStart();

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={[styles.header, rowDir]}>
            <View style={styles.headerSpacer} />
            <Text style={styles.title}>{t('journal.pick_record_title')}</Text>
            <HeaderIconButton onPress={onClose} accessibilityLabel={t('common.close')}>
              <Ionicons name="close" size={24} color={colors.primaryText} />
            </HeaderIconButton>
          </View>

          {records.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{t('journal.pick_record_empty_title')}</Text>
              <Text style={styles.emptySubtitle}>{t('journal.pick_record_empty_subtitle')}</Text>
            </View>
          ) : (
            <FlatList
              data={records}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.row, rowDir]}
                  onPress={() => onSelect(item)}
                  activeOpacity={0.75}
                >
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, align]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {item.latest_note_preview ? (
                      <Text style={[styles.rowSubtitle, align]} numberOfLines={1}>
                        {item.latest_note_preview}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name={chevronForwardIcon()} size={18} color={colors.secondaryText} />
                </TouchableOpacity>
              )}
            />
          )}
        </View>
    </BottomSheetModal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      maxHeight: '70%',
      backgroundColor: c.panel,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 20,
      paddingHorizontal: 20,
      gap: 12,
      shadowColor: '#1E1E1E',
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      boxShadow: '0px -3px 8px rgba(30, 30, 30, 0.080)',
      elevation: 12,
    },
    header: {
      alignItems: 'center',
      minHeight: 32,
      marginBottom: 8,
    },
    headerSpacer: { width: 32 },
    title: {
      flex: 1,
      textAlign: 'center',
      fontFamily: 'Rubik-Medium',
      fontSize: 18,
      color: c.primaryText,
    },
    list: {
      flexGrow: 0,
    },
    listContent: {
      paddingBottom: 8,
      gap: 8,
    },
    row: {
      alignItems: 'center',
      gap: 12,
      backgroundColor: c.surface,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    rowText: {
      flex: 1,
      gap: 4,
    },
    rowTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      color: c.primaryText,
    },
    rowSubtitle: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      color: c.secondaryText,
    },
    empty: {
      paddingVertical: 28,
      paddingHorizontal: 8,
      gap: 8,
      alignItems: 'center',
    },
    emptyTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      color: c.primaryText,
      textAlign: 'center',
    },
    emptySubtitle: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      color: c.secondaryText,
      textAlign: 'center',
    },
  });
