import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import type { TextFieldFocusHandler } from '@/hooks/useKeyboardAwareScroll';
import { useDeferredFocus } from '@/hooks/useDeferredFocus';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { centeredInputText } from '@/constants/textField';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import AppTextInput from '@/components/ui/AppTextInput';
import { t } from '@/i18n';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export function useHealthNoteCardLayout() {
  return useMemo(() => ({
    cardWidth: '100%' as const,
    cardRadius: 12,
    cardPadTop: 14,
    cardPadH: 16,
    cardPadBottom: 20,
    innerGap: 12,
    imageHeight: 160,
    imageRadius: 12,
    iconRowHeight: 24,
    iconRowGap: 16,
  }), []);
}

interface HealthNoteEditorCardProps {
  noteText: string;
  onChangeNoteText: (text: string) => void;
  photoUri: string | null;
  onPickImage: () => void;
  reminderValue?: string | null;
  onReminderPress: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  onNoteFocus?: TextFieldFocusHandler;
  /** Autosave screens flush the pending write when the field loses focus. */
  onNoteBlur?: () => void;
  /**
   * Add-note only: topic-card width → single-line name field. No multiline.
   * Edit-note omits this.
   */
  cardWidth?: number;
}

export default function HealthNoteEditorCard({
  noteText,
  onChangeNoteText,
  photoUri,
  onPickImage,
  reminderValue,
  onReminderPress,
  placeholder,
  autoFocus = false,
  onNoteFocus,
  onNoteBlur,
  cardWidth,
}: HealthNoteEditorCardProps) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const align = textAlignStart();
  const layout = useHealthNoteCardLayout();
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(photoUri) && !imageFailed;
  const inputRef = useDeferredFocus(autoFocus);
  const singleLine = cardWidth != null;

  useEffect(() => {
    setImageFailed(false);
  }, [photoUri]);

  const handleChangeText = (text: string) => {
    onChangeNoteText(singleLine ? text.replace(/[\r\n]+/g, ' ') : text);
  };

  return (
    <View
      style={[
        styles.card,
        {
          width: cardWidth ?? '100%',
          alignSelf: cardWidth != null ? 'center' : undefined,
          borderRadius: layout.cardRadius,
          paddingTop: layout.cardPadTop,
          paddingHorizontal: layout.cardPadH,
          paddingBottom: layout.cardPadBottom,
        },
      ]}
    >
      <View style={[styles.inner, { gap: layout.innerGap }]}>
        {showImage ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onPickImage}
            style={{
              width: '100%',
              height: layout.imageHeight,
              borderRadius: layout.imageRadius,
              overflow: 'hidden',
              backgroundColor: colors.background,
            }}
          >
            <Image
              source={{ uri: photoUri! }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
              onError={() => setImageFailed(true)}
            />
          </TouchableOpacity>
        ) : null}

        {singleLine ? (
          <View style={styles.nameInner}>
            <AppTextInput
              ref={inputRef}
              style={styles.nameInput}
              value={noteText}
              onChangeText={handleChangeText}
              onFocus={onNoteFocus}
              onBlur={onNoteBlur}
              multiline={false}
              numberOfLines={1}
              placeholder={placeholder ?? t('journal.note_placeholder')}
              placeholderTextColor={colors.secondaryText}
              textAlignVertical="center"
              submitBehavior="blurAndSubmit"
              underlineColorAndroid="transparent"
            />
          </View>
        ) : (
          <AppTextInput
            ref={inputRef}
            style={[styles.noteInput, styles.inputStretch]}
            value={noteText}
            onChangeText={handleChangeText}
            onFocus={onNoteFocus}
            onBlur={onNoteBlur}
            multiline
            placeholder={placeholder ?? t('journal.note_placeholder')}
            placeholderTextColor={colors.secondaryText}
            textAlignVertical="top"
            submitBehavior="blurAndSubmit"
          />
        )}

        {reminderValue ? (
          <TouchableOpacity
            style={[styles.reminderRow, rowDir]}
            activeOpacity={0.8}
            onPress={onReminderPress}
          >
            <Text style={[styles.reminderLabel, align]}>{t('journal.reminder_label')}</Text>
            <Text style={[styles.reminderValue, align]} numberOfLines={1}>
              {reminderValue}
            </Text>
          </TouchableOpacity>
        ) : null}

        <View
          style={[
            styles.iconRow,
            rowDir,
            { height: layout.iconRowHeight, gap: layout.iconRowGap },
          ]}
        >
          <TouchableOpacity onPress={onPickImage} hitSlop={8} activeOpacity={0.7}>
            <Ionicons name="image-outline" size={24} color={colors.secondaryText} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onReminderPress}
            hitSlop={8}
            activeOpacity={0.7}
            accessibilityLabel={t('journal.add_reminder')}
          >
            <Ionicons name="notifications-outline" size={24} color={colors.secondaryText} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    width: '100%',
    shadowColor: '#2D2D2A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 20,
    boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
    elevation: 4,
  },
  inner: {
    width: '100%',
  },
  inputStretch: {
    width: '100%',
    alignSelf: 'stretch',
  },
  noteInput: {
    fontFamily: 'Rubik-Regular',
    fontSize: 16,
    lineHeight: 24,
    color: c.primaryText,
    padding: 0,
    margin: 0,
    minHeight: 24,
    includeFontPadding: false,
    textAlignVertical: 'top',
  },
  nameInner: {
    width: '100%',
    justifyContent: 'center',
    overflow: 'visible',
  },
  /** Topic name clone — single line only. */
  nameInput: {
    ...centeredInputText({
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      color: c.primaryText,
    }),
    width: '100%',
    alignSelf: 'stretch',
  },
  reminderRow: {
    alignItems: 'center',
    gap: 6,
    flexWrap: 'nowrap',
  },
  reminderLabel: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: 20,
    color: c.primaryText,
    flexShrink: 0,
  },
  reminderValue: {
    fontFamily: 'Rubik-Regular',
    fontSize: 14,
    lineHeight: 20,
    color: c.primaryText,
    flexShrink: 1,
  },
  iconRow: {
    alignItems: 'center',
  },
});
