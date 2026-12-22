import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';
import BottomSheetModal from '@/components/ui/BottomSheetModal';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import HeaderIconButton from '@/components/ui/HeaderIconButton';
import CalendarPickerCore from '@/components/pickers/CalendarPickerCore';
import { headerRowDirection } from '@/utils/rtl';
import { isBeforeIsoDate, parseIsoDate, toIsoDate } from '@/utils/calendar';

interface BirthDatePickerSheetProps {
  visible: boolean;
  initialDate: Date | null;
  onClose: () => void;
  onConfirm: (isoDate: string) => void;
  /** Allow selecting dates in the future (reminders / vaccine next date). */
  allowFuture?: boolean;
  /** Optional sheet title override. */
  title?: string;
  /** Confirm button label. Defaults to date-picker Apply. */
  confirmLabel?: string;
  /** Earliest selectable date (YYYY-MM-DD). */
  minDate?: string;
}

export default function BirthDatePickerSheet({
  visible,
  initialDate,
  onClose,
  onConfirm,
  allowFuture = false,
  title,
  confirmLabel,
  minDate,
}: BirthDatePickerSheetProps) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { isRTL } = useLocale();
  const [selected, setSelected] = useState<Date | null>(initialDate);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let next = initialDate;
    if (next && minDate && isBeforeIsoDate(next, minDate)) {
      next = parseIsoDate(minDate);
    }
    setSelected(next);
    setResetKey((k) => k + 1);
  }, [visible, initialDate, minDate]);

  const handleConfirm = () => {
    if (!selected) return;
    const iso = toIsoDate(selected);
    if (minDate && isBeforeIsoDate(selected, minDate)) return;
    onConfirm(iso);
    onClose();
  };

  const canConfirm = Boolean(
    selected && !(minDate && isBeforeIsoDate(selected, minDate)),
  );

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={[styles.header, headerRowDirection(isRTL)]}>
            <View style={styles.headerSpacer} />
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {title ?? t('petOnboarding.birth_sheet_title')}
            </Text>
            <HeaderIconButton onPress={onClose} accessibilityLabel={t('petOnboarding.photo_close_a11y')}>
              <Ionicons name="close" size={24} color={colors.primaryText} />
            </HeaderIconButton>
          </View>

          <View style={styles.body}>
            <CalendarPickerCore
              value={selected}
              onChange={setSelected}
              allowFuture={allowFuture}
              minDate={minDate}
              resetKey={resetKey}
            />
          </View>

          <Pressable
            onPress={handleConfirm}
            disabled={!canConfirm}
            style={[styles.confirmBtn, !canConfirm && styles.confirmBtnDisabled]}
          >
            <Text style={styles.confirmText}>
              {confirmLabel ?? t('common.save')}
            </Text>
          </Pressable>
        </View>
    </BottomSheetModal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      width: '100%',
      backgroundColor: c.panel,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 28,
      paddingHorizontal: 20,
      gap: 22,
      shadowColor: '#1E1E1E',
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      boxShadow: '0px -3px 8px rgba(30, 30, 30, 0.080)',
      elevation: 12,
    },
    header: {
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 32,
    },
    headerSpacer: {
      width: 32,
    },
    sheetTitle: {
      flex: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      color: c.primaryText,
      textAlign: 'center',
    },
    body: {
      width: '100%',
    },
    confirmBtn: {
      ...PRIMARY_BUTTON,
      backgroundColor: c.brand,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
    },
    confirmBtnDisabled: {
      backgroundColor: c.button.disabledBg,
    },
    confirmText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 24,
      color: c.button.primaryText,
      textAlign: 'center',
    },
  });

