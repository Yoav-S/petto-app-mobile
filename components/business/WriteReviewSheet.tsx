import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomSheetModal from '@/components/ui/BottomSheetModal';
import HeaderIconButton from '@/components/ui/HeaderIconButton';
import AppTextInput from '@/components/ui/AppTextInput';
import {
  dismissKeyboard,
  useKeyboardCoveredInset,
} from '@/components/ui/keyboardUtils';
import { type ThemeColors } from '@/constants/theme';
import { centeredInputText } from '@/constants/textField';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { t } from '@/i18n';
import { getErrorMessage } from '@/services/errors';
import { savePlaceReview, type PlaceReview } from '@/services/places';

const SCORES = [1, 2, 3, 4, 5] as const;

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
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  /**
   * Only lift by what's still covering the window.
   * Android resize → ~0 so Save stays at the real screen bottom.
   * iOS → IME cover so Save sits on the bottom of the remaining space.
   */
  const lift = useKeyboardCoveredInset();
  const toast = useToast();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const maxSheetHeight = Math.max(
    260,
    windowHeight - lift - Math.max(insets.top, 12),
  );
  const footerPadBottom = Math.max(insets.bottom, 16);

  useEffect(() => {
    if (!visible) return;
    setRating(null);
    setComment('');
  }, [visible]);

  const save = async () => {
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
    <BottomSheetModal visible={visible} onClose={onClose}>
      <View style={[styles.liftWrap, { paddingBottom: lift }]}>
        <View style={[styles.sheet, { maxHeight: maxSheetHeight }]}>
          <View style={styles.header}>
            <View style={styles.headerSide} />
            <Text style={styles.title}>{t('business.write_review')}</Text>
            <HeaderIconButton
              onPress={onClose}
              accessibilityLabel={t('petOnboarding.photo_close_a11y')}
            >
              <Ionicons name="close" size={24} color={colors.primaryText} />
            </HeaderIconButton>
          </View>

          <Pressable accessible={false} onPress={dismissKeyboard} style={styles.body}>
            <View style={styles.experience}>
              <Text style={styles.label}>{t('business.experience')}</Text>
              <View style={styles.scores}>
                {SCORES.map((score) => {
                  const selected = rating === score;
                  return (
                    <TouchableOpacity
                      key={score}
                      style={[styles.score, selected && styles.scoreSelected]}
                      onPress={() => setRating(score)}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.scoreText, selected && styles.scoreTextSelected]}>
                        {score}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.descriptionCard}>
              <Text style={styles.label}>{t('business.tell_us')}</Text>
              <AppTextInput
                value={comment}
                onChangeText={(text) => setComment(text.replace(/[\r\n]+/g, ' '))}
                placeholder={t('business.how_it_was')}
                placeholderTextColor={colors.secondaryText}
                style={styles.descriptionInput}
                multiline={false}
                numberOfLines={1}
                maxLength={1000}
                textAlignVertical="center"
                submitBehavior="blurAndSubmit"
                underlineColorAndroid="transparent"
              />
            </View>
          </Pressable>

          <View style={[styles.footer, { paddingBottom: footerPadBottom }]}>
            <TouchableOpacity
              style={[styles.save, !rating && styles.saveDisabled]}
              disabled={!rating || saving}
              onPress={() => void save()}
            >
              {saving ? (
                <ActivityIndicator color="#F6F7F9" />
              ) : (
                <Text style={styles.saveLabel}>{t('common.save')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </BottomSheetModal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    liftWrap: {
      width: '100%',
      flex: 1,
      justifyContent: 'flex-end',
    },
    sheet: {
      width: '100%',
      backgroundColor: c.panel,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      shadowColor: '#1E1E1E',
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      boxShadow: '0px -3px 8px rgba(30, 30, 30, 0.080)',
      elevation: 12,
    },
    header: {
      flexShrink: 0,
      paddingTop: 32,
      paddingHorizontal: 20,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerSide: {
      width: 32,
      height: 32,
    },
    title: {
      flex: 1,
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      textAlign: 'center',
      color: c.primaryText,
    },
    body: {
      flexShrink: 0,
      paddingTop: 22,
      paddingHorizontal: 20,
      paddingBottom: 22,
      gap: 22,
    },
    experience: {
      alignSelf: 'stretch',
      gap: 16,
      flexShrink: 0,
    },
    label: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    scores: {
      flexDirection: 'row',
      gap: 4,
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
    /** Same chrome as topic description card — label + single-line body. */
    descriptionCard: {
      alignSelf: 'stretch',
      flexShrink: 0,
      backgroundColor: c.surface,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      gap: 3,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 3,
    },
    descriptionInput: {
      ...centeredInputText({
        fontFamily: 'Rubik-Regular',
        fontSize: 16,
        color: c.primaryText,
      }),
      width: '100%',
      alignSelf: 'stretch',
    },
    footer: {
      flexShrink: 0,
      paddingTop: 12,
      paddingHorizontal: 20,
      backgroundColor: c.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    save: {
      height: 48,
      borderRadius: 12,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveDisabled: {
      opacity: 0.5,
    },
    saveLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 24,
      color: '#F6F7F9',
    },
  });
