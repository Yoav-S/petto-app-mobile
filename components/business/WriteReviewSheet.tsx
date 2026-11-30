import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Platform,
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
  useKeyboardOpen,
} from '@/components/ui/keyboardUtils';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { t } from '@/i18n';
import { getErrorMessage } from '@/services/errors';
import { savePlaceReview, type PlaceReview } from '@/services/places';

const SCORES = [1, 2, 3, 4, 5] as const;
/** Fixed writing-box height — text scrolls inside; sheet never grows with content. */
const COMMENT_INPUT_HEIGHT = 108;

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
   * Lift only by what still covers the window. Full IME height double-counts when
   * Android already resized the window and clips "Tell us about it".
   */
  const lift = useKeyboardCoveredInset();
  const keyboardOpen = useKeyboardOpen();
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

            <View style={styles.description}>
              <Text style={styles.label}>{t('business.tell_us')}</Text>
              <View style={styles.inputShell}>
                <AppTextInput
                  value={comment}
                  onChangeText={setComment}
                  placeholder={t('business.how_it_was')}
                  placeholderTextColor={colors.secondaryText}
                  style={styles.input}
                  multiline
                  scrollEnabled
                  textAlignVertical="top"
                  maxLength={1000}
                  returnKeyType="done"
                  enterKeyHint="done"
                  blurOnSubmit
                  underlineColorAndroid="transparent"
                  onSubmitEditing={dismissKeyboard}
                />
              </View>
            </View>
          </Pressable>

          {!keyboardOpen ? (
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
          ) : null}
        </View>
      </View>
    </BottomSheetModal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    liftWrap: {
      width: '100%',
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
    description: {
      gap: 6,
      flexShrink: 0,
    },
    inputShell: {
      height: COMMENT_INPUT_HEIGHT,
      maxHeight: COMMENT_INPUT_HEIGHT,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    input: {
      height: COMMENT_INPUT_HEIGHT,
      maxHeight: COMMENT_INPUT_HEIGHT,
      paddingTop: 12,
      paddingBottom: 12,
      paddingHorizontal: 16,
      margin: 0,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      // No lineHeight — Android clips multiline text / grows the field with it.
      color: c.primaryText,
      textAlignVertical: 'top',
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : null),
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
