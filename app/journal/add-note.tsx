import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import HeaderScrollLayout from '@/components/ui/HeaderScrollLayout';
import CreateScreenShell from '@/components/ui/CreateScreenShell';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { pickImageFromCamera, pickImageFromLibrary } from '@/services/imagePicker';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import ScreenHeader from '@/components/ui/ScreenHeader';
import { DiscardChangesModal } from '@/components/ui/ConfirmModal';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import HealthNoteEditorCard from '@/components/health/HealthNoteEditorCard';
import { HealthFormScreen } from '@/components/health/HealthKeyboardFooter';
import ReminderPickerSheet from '@/components/health/ReminderPickerSheet';
import EditPhotoSheet from '@/components/health/EditPhotoSheet';
import { t } from '@/i18n';
import { useActivePet } from '@/store/petStore';
import { addNote, getRecord } from '@/services/health';
import {
  healthReminderTitle,
  upsertHealthReminder,
  type HealthReminderDraft,
} from '@/services/healthReminder';
import { uploadHealthNotePhoto } from '@/services/storage';
import { getErrorMessage } from '@/services/errors';
import { presentPremiumLimitFromError } from '@/services/subscription';
import { formatDisplayDate } from '@/utils/calendar';
import { normalizeRouteParam } from '@/utils/routeParams';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

function reminderLabel(draft: HealthReminderDraft): string {
  return `${formatDisplayDate(draft.date)} ${draft.time}`;
}

export default function AddNoteScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const toast = useToast();
  const router = useRouter();
  const { recordId: recordIdParam } = useLocalSearchParams<{ recordId?: string }>();
  const recordId = normalizeRouteParam(recordIdParam);
  const { activePetId } = useActivePet();
  const { contentWidth } = useResponsiveLayout();

  const [recordTitle, setRecordTitle] = useState('');
  const [loadingRecord, setLoadingRecord] = useState(true);
  const [note, setNote] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string | null>(null);
  const [reminderDraft, setReminderDraft] = useState<HealthReminderDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reminderSheetVisible, setReminderSheetVisible] = useState(false);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);

  useEffect(() => {
    if (!recordId) {
      router.replace('/journal/add' as never);
      return;
    }
    if (!activePetId) {
      setLoadingRecord(false);
      return;
    }
    getRecord(activePetId, recordId)
      .then((record) => setRecordTitle(record.title))
      .catch(() => {})
      .finally(() => setLoadingRecord(false));
  }, [activePetId, recordId, router]);

  // At least one of: description, image, or reminder (any combo is fine).
  const canSave =
    (note.trim().length > 0 || Boolean(photoUri) || reminderDraft != null) &&
    !submitting &&
    !loadingRecord;
  const isDirty = note.length > 0 || Boolean(photoUri) || reminderDraft != null;
  const { discardVisible, onDiscard, onStay, skipPrompt } = useUnsavedChangesGuard(
    isDirty,
    submitting,
  );

  const handlePickedPhoto = async (source: 'camera' | 'library') => {
    setReminderSheetVisible(false);
    const picked =
      source === 'camera' ? await pickImageFromCamera() : await pickImageFromLibrary();
    if (picked === 'denied') {
      Alert.alert(t('petOnboarding.photo_permission_title'), t('petOnboarding.photo_permission_body'));
      return;
    }
    if (picked?.uri) {
      setPhotoUri(picked.uri);
      setPhotoMime(picked.mimeType);
    }
  };

  const handleSave = async () => {
    Keyboard.dismiss();
    if (!canSave || !recordId) return;
    if (!activePetId) {
      toast.showError(getErrorMessage(new Error('NO_ACTIVE_PET')));
      return;
    }
    try {
      setSubmitting(true);

      let photoUrl: string | undefined;
      if (photoUri) {
        photoUrl = await uploadHealthNotePhoto(photoUri, photoMime);
        if (!photoUrl.startsWith('https://')) {
          throw new Error('IMAGE_UPLOAD_FAILED');
        }
      }

      let linkedReminderId: string | undefined;
      if (reminderDraft) {
        linkedReminderId = await upsertHealthReminder(
          activePetId,
          reminderDraft,
          healthReminderTitle(note, recordTitle),
        );
      }

      await addNote(activePetId, recordId, {
        text: note.trim(),
        photo_url: photoUrl,
        linked_reminder_id: linkedReminderId,
      });

      skipPrompt(() => router.back());
    } catch (err) {
      if (!presentPremiumLimitFromError(err)) {
        toast.showError(getErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const header = <ScreenHeader title={t('journal.add_note')} fit="wrap" />;

  if (!recordId) {
    return (
      <CreateScreenShell>
        <HeaderScrollLayout header={header} edges={['left', 'right']}>
          {({ paddingTop }) => (
            <View style={[styles.centered, { paddingTop }]}>
              <ActivityIndicator color={colors.primaryText} />
            </View>
          )}
        </HeaderScrollLayout>
      </CreateScreenShell>
    );
  }

  return (
    <>
      <CreateScreenShell>
        <HeaderScrollLayout
          header={header}
          edges={['left', 'right']}
          topFade={false}
          bottomFade
          contentGap={16}
          chromePaddingBottom={0}
        >
          {({ paddingTop }) => (
            <>
              <HealthFormScreen
                scrollInsetTop={paddingTop}
                footer={{
                  label: t('common.save'),
                  disabled: !canSave,
                  loading: submitting,
                  onPress: handleSave,
                }}
              >
                <HealthNoteEditorCard
                  noteText={note}
                  onChangeNoteText={setNote}
                  photoUri={photoUri}
                  onPickImage={() => {
                    Keyboard.dismiss();
                    setReminderSheetVisible(false);
                    setPhotoSheetVisible(true);
                  }}
                  reminderValue={reminderDraft ? reminderLabel(reminderDraft) : null}
                  onReminderPress={() => {
                    Keyboard.dismiss();
                    setPhotoSheetVisible(false);
                    setReminderSheetVisible(true);
                  }}
                  placeholder={t('journal.note_body_placeholder')}
                  cardWidth={contentWidth}
                />
              </HealthFormScreen>

              <EditPhotoSheet
                visible={photoSheetVisible}
                hasPhoto={Boolean(photoUri)}
                onClose={() => setPhotoSheetVisible(false)}
                onTake={() => {
                  setPhotoSheetVisible(false);
                  void handlePickedPhoto('camera');
                }}
                onChoose={() => {
                  setPhotoSheetVisible(false);
                  void handlePickedPhoto('library');
                }}
                onRemove={
                  photoUri
                    ? () => {
                        setPhotoSheetVisible(false);
                        setPhotoUri(null);
                        setPhotoMime(null);
                      }
                    : undefined
                }
              />

              <ReminderPickerSheet
                visible={reminderSheetVisible}
                initialDate={reminderDraft?.date}
                initialEndDate={reminderDraft?.endDate}
                initialTime={reminderDraft?.time}
                initialRepeat={reminderDraft?.repeat}
                initialAlert={reminderDraft?.alert}
                onClose={() => setReminderSheetVisible(false)}
                onConfirm={setReminderDraft}
                onRemove={
                  reminderDraft
                    ? () => {
                        setReminderDraft(null);
                        setReminderSheetVisible(false);
                      }
                    : undefined
                }
              />
            </>
          )}
        </HeaderScrollLayout>
      </CreateScreenShell>
      <DiscardChangesModal
        visible={discardVisible}
        onDiscard={onDiscard}
        onStay={onStay}
      />
    </>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
