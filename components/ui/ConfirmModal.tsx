import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  type ViewStyle,
} from 'react-native';
import { EDGE_TO_EDGE_MODAL_PROPS } from '@/constants/modalProps';
import { Radius, Spacing, type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useSettledModalVisible } from '@/components/ui/BottomSheetModal';
import { useLocale, useT } from '@/context/LocaleContext';
import { headerRowDirection, modalDirection } from '@/utils/rtl';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText: string;
  onConfirm: () => void;
  onCancel: () => void;
  cancelText?: string;
  variant?: 'danger' | 'primary';
  /** One button. Used for notices that only dismiss. */
  hideCancel?: boolean;
}

const MODAL = {
  maxWidth: 316,
  padH: 20,
  padV: 36,
  /** Title → subtitle. */
  copyGap: 6,
  /** Subtitle → buttons: ~3× the title/subtitle gap (Figma inner 20). */
  copyToButtonsGap: 20,
  buttonRowGap: 12,
  buttonPadH: 16,
  buttonPadV: 12,
  buttonHeight: 44,
  buttonRadius: 10,
} as const;

/** Shared chrome — cancel/confirm get different flex so the red action is wider. */
const BUTTON_SHAPE: ViewStyle = {
  flexShrink: 1,
  flexBasis: 0,
  minWidth: 0,
  minHeight: MODAL.buttonHeight,
  paddingHorizontal: MODAL.buttonPadH,
  paddingVertical: MODAL.buttonPadV,
  borderRadius: MODAL.buttonRadius,
  alignItems: 'center',
  justifyContent: 'center',
};

/** Dialog chrome only — can sit in a root Modal or inside an open bottom sheet. */
export function ConfirmDialogSurface({
  title,
  message,
  confirmText,
  onConfirm,
  onCancel,
  cancelText,
  variant = 'danger',
  hideCancel = false,
}: Omit<ConfirmModalProps, 'visible'>) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const { contentWidth } = useResponsiveLayout();
  const modalWidth = Math.min(contentWidth + Spacing.lg * 2, MODAL.maxWidth);

  return (
    <TouchableWithoutFeedback onPress={onCancel}>
      <View style={styles.overlay}>
        <TouchableWithoutFeedback>
          <View
            style={[
              styles.modalContainer,
              {
                width: modalWidth,
                maxWidth: '100%',
                paddingHorizontal: MODAL.padH,
                paddingVertical: MODAL.padV,
                gap: MODAL.copyToButtonsGap,
              },
            ]}
          >
            <View style={[styles.copyBlock, { gap: MODAL.copyGap }]}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.message}>{message}</Text>
            </View>

            <View style={[styles.buttonRow, headerRowDirection(isRTL), { gap: MODAL.buttonRowGap }]}>
              {hideCancel ? null : (
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={onCancel}
                  activeOpacity={0.7}
                >
                  <Text
                    style={styles.cancelText}
                    numberOfLines={1}
                    ellipsizeMode="clip"
                    allowFontScaling={false}
                  >
                    {cancelText ?? t('common.cancel')}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  variant === 'primary' ? styles.confirmButtonPrimary : styles.confirmButton,
                  hideCancel ? styles.confirmButtonSolo : null,
                ]}
                onPress={onConfirm}
                activeOpacity={0.7}
              >
                <Text
                  style={
                    variant === 'primary' ? styles.confirmTextPrimary : styles.confirmText
                  }
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  allowFontScaling={false}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {confirmText}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </View>
    </TouchableWithoutFeedback>
  );
}

export default function ConfirmModal({
  visible,
  ...dialogProps
}: ConfirmModalProps) {
  const { isRTL } = useLocale();
  const presented = useSettledModalVisible(visible);

  if (!presented) return null;

  return (
    <Modal
      {...EDGE_TO_EDGE_MODAL_PROPS}
      visible
      animationType="fade"
      onRequestClose={dialogProps.onCancel}
    >
      <View style={[{ flex: 1 }, modalDirection(isRTL)]}>
        <ConfirmDialogSurface {...dialogProps} />
      </View>
    </Modal>
  );
}

/** Save-button screens: leave without writing the current edits. */
export function DiscardChangesModal({
  visible,
  onDiscard,
  onStay,
}: {
  visible: boolean;
  onDiscard: () => void;
  onStay: () => void;
}) {
  const t = useT();
  return (
    <ConfirmModal
      visible={visible}
      title={t('common.discard_title')}
      message={t('common.discard_body')}
      confirmText={t('common.discard')}
      onConfirm={onDiscard}
      onCancel={onStay}
    />
  );
}

export function SignOutModal({
  visible,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  return (
    <ConfirmModal
      visible={visible}
      title={t('common.sign_out_title')}
      message={t('common.sign_out_body')}
      confirmText={t('common.sign_out')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  modalContainer: {
    backgroundColor: c.surface,
    alignItems: 'stretch',
    borderRadius: Radius.lg,
    shadowColor: '#2D2D2A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.080)',
    elevation: 8,
  },
  copyBlock: {
    width: '100%',
    alignItems: 'center',
  },
  title: {
    width: '100%',
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    lineHeight: 20,
    color: c.primaryText,
    textAlign: 'center',
  },
  message: {
    width: '100%',
    fontFamily: 'Rubik-Regular',
    fontSize: 14,
    lineHeight: 20,
    color: c.secondaryText,
    textAlign: 'center',
  },
  buttonRow: {
    width: '100%',
    alignItems: 'stretch',
    justifyContent: 'center',
    flexWrap: 'nowrap',
  },
  cancelButton: {
    ...BUTTON_SHAPE,
    // Slightly narrower than the red confirm action.
    flexGrow: 1,
    backgroundColor: c.panel,
  },
  confirmButton: {
    ...BUTTON_SHAPE,
    // Extra width so long “delete / I’m sure” labels stay on one line.
    flexGrow: 1.45,
    backgroundColor: c.dangerSoft,
  },
  confirmButtonPrimary: {
    ...BUTTON_SHAPE,
    flexGrow: 1.45,
    backgroundColor: c.button.primaryBg,
  },
  confirmButtonSolo: {
    flexGrow: 1,
  },
  cancelText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: c.primaryText,
    textAlign: 'center',
  },
  confirmText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: c.error,
    textAlign: 'center',
  },
  confirmTextPrimary: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 18,
    color: c.button.primaryText,
    textAlign: 'center',
  },
});
