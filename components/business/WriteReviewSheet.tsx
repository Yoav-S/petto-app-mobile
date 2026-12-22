import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import HeaderTitle, { TITLE_FROM_ARROW } from '@/components/ui/HeaderTitle';
import AppTextInput from '@/components/ui/AppTextInput';
import { HEADER_LAYOUT } from '@/constants/layout';
import { useHeaderTopPadding } from '@/utils/headerLayout';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';
import { EDGE_TO_EDGE_MODAL_PROPS } from '@/constants/modalProps';
import { type ThemeColors } from '@/constants/theme';
import { centeredInputText } from '@/constants/textField';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { t } from '@/i18n';
import { getErrorMessage } from '@/services/errors';
import { savePlaceReview, type PlaceReview } from '@/services/places';
import { useLocale } from '@/context/LocaleContext';
import { chevronBackIcon, headerRowDirection } from '@/utils/rtl';

const SCORES = [1, 2, 3, 4, 5] as const;
const SUBMIT_BUTTON_HEIGHT = 48;
const FOOTER_PAD_TOP = 12;

interface WriteReviewSheetProps {
  visible: boolean;
  businessId: string;
  onClose: () => void;
  onSaved: (review: PlaceReview) => void;
}

export default function WriteReviewSheet({
  visible,
  businessId,
  onClose,
  onSaved,
}: WriteReviewSheetProps) {
  const { isRTL } = useLocale();
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const headerTop = useHeaderTopPadding();
  const toast = useToast();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const footerPadBottom = Math.max(insets.bottom, 16);
  const footerHeight = FOOTER_PAD_TOP + SUBMIT_BUTTON_HEIGHT + footerPadBottom;

  useEffect(() => {
    if (!visible) return;
    setRating(null);
    setComment('');
  }, [visible]);

  const submit = async () => {
    if (!rating || saving) return;
    dismissKeyboard();
    try {
      setSaving(true);
      const saved = await savePlaceReview(businessId, { rating, comment });
      onSaved(saved);
      onClose();
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      {...EDGE_TO_EDGE_MODAL_PROPS}
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      {/* Always physical LTR shell — Hebrew uses row-reverse + textAlign right (iOS-safe). */}
      <View style={[styles.screen, styles.screenLtr]}>
        <View style={[styles.headerCard, { paddingTop: headerTop }]}>
          <View style={[styles.headerRow, headerRowDirection(isRTL)]}>
            <HeaderIconButton
              onPress={onClose}
              accessibilityLabel={t('petOnboarding.back')}
            >
              <Ionicons
                name={chevronBackIcon()}
                size={HEADER_ICON_BTN.iconSize}
                color={colors.primaryText}
              />
            </HeaderIconButton>
            <View style={styles.titleSlot}>
              <HeaderTitle>{t('business.write_review')}</HeaderTitle>
            </View>
          </View>
        </View>

        <Pressable
          accessible={false}
          onPress={dismissKeyboard}
          style={[styles.body, { paddingBottom: footerHeight + 16 }]}
        >
          <View style={styles.formCard}>
            <View style={styles.experience}>
              {/* flex-end pack — textAlign alone is flaky inside iOS Modals. */}
              <View
                style={[
                  styles.labelRow,
                  { alignItems: isRTL ? 'flex-end' : 'flex-start' },
                ]}
              >
                <Text
                  style={[
                    styles.label,
                    {
                      textAlign: isRTL ? 'right' : 'left',
                      writingDirection: isRTL ? 'rtl' : 'ltr',
                    },
                  ]}
                >
                  {t('business.experience')}
                </Text>
              </View>
              <View style={[styles.scores, styles.scoresLtr]}>
                {SCORES.map((score) => {
                  const selected = rating === score;
                  return (
                    <TouchableOpacity
                      key={score}
                      style={[styles.score, selected && styles.scoreSelected]}
                      onPress={() => setRating(score)}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.scoreText, selected && styles.scoreTextSelected]}
                      >
                        {score}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.descriptionField}>
              <View
                style={[
                  styles.labelRow,
                  { alignItems: isRTL ? 'flex-end' : 'flex-start' },
                ]}
              >
                <Text
                  style={[
                    styles.label,
                    {
                      textAlign: isRTL ? 'right' : 'left',
                      writingDirection: isRTL ? 'rtl' : 'ltr',
                    },
                  ]}
                >
                  {t('business.tell_us')}
                </Text>
              </View>
              <View style={styles.descriptionInputShell}>
                <AppTextInput
                  value={comment}
                  onChangeText={(text) => setComment(text.replace(/[\r\n]+/g, ' '))}
                  placeholder={t('business.how_it_was')}
                  placeholderTextColor={colors.secondaryText}
                  style={styles.descriptionInput}
                  textAlign={isRTL ? 'right' : 'left'}
                  multiline={false}
                  numberOfLines={1}
                  maxLength={1000}
                  returnKeyType="done"
                  enterKeyHint="done"
                  textAlignVertical="center"
                  underlineColorAndroid="transparent"
                />
              </View>
            </View>
          </View>
        </Pressable>

        <View style={[styles.footer, { paddingBottom: footerPadBottom }]}>
          <TouchableOpacity
            style={[styles.submit, !rating && styles.submitDisabled]}
            disabled={!rating || saving}
            onPress={() => void submit()}
          >
            {saving ? (
              <ActivityIndicator color="#F6F7F9" />
            ) : (
              <Text style={styles.submitLabel}>{t('business.submit')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.background,
    },
    screenLtr: {
      direction: 'ltr',
    },
    headerCard: {
      width: '100%',
      paddingHorizontal: 20,
      paddingBottom: 22,
      backgroundColor: c.surface,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0x14 / 255,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px 0px #2D2D2A14',
      elevation: 4,
      overflow: 'visible',
    },
    headerRow: {
      alignItems: 'center',
      minHeight: HEADER_LAYOUT.height,
      paddingVertical: HEADER_LAYOUT.paddingVertical,
      gap: TITLE_FROM_ARROW,
    },
    titleSlot: {
      flex: 1,
      minWidth: 0,
    },
    body: {
      flex: 1,
      paddingTop: 16,
    },
    formCard: {
      alignSelf: 'stretch',
      width: '100%',
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      paddingHorizontal: 20,
      gap: 22,
    },
    experience: {
      alignSelf: 'stretch',
      gap: 16,
      flexShrink: 0,
    },
    labelRow: {
      direction: 'ltr',
      width: '100%',
      alignSelf: 'stretch',
    },
    label: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    scores: {
      flexWrap: 'nowrap',
      gap: 10,
      alignSelf: 'stretch',
    },
    scoresLtr: {
      direction: 'ltr',
      flexDirection: 'row',
    },
    score: {
      width: 42,
      height: 42,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scoreSelected: {
      backgroundColor: c.brand,
      borderColor: c.brand,
    },
    scoreText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      textAlign: 'center',
      color: c.primaryText,
    },
    scoreTextSelected: {
      color: '#F6F7F9',
    },
    descriptionField: {
      alignSelf: 'stretch',
      flexShrink: 0,
      gap: 6,
    },
    descriptionInputShell: {
      alignSelf: 'stretch',
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    descriptionInput: {
      ...centeredInputText({
        fontFamily: 'Rubik-Regular',
        fontSize: 16,
        color: c.primaryText,
      }),
      width: '100%',
      alignSelf: 'stretch',
      padding: 0,
      margin: 0,
    },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: FOOTER_PAD_TOP,
      paddingHorizontal: 20,
      backgroundColor: c.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    submit: {
      height: SUBMIT_BUTTON_HEIGHT,
      borderRadius: 12,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    submitDisabled: {
      opacity: 0.5,
    },
    submitLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 24,
      color: '#F6F7F9',
    },
  });
