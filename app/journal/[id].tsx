import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import ListRowPressable from '@/components/ui/ListRowPressable';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HeaderScrollLayout from '@/components/ui/HeaderScrollLayout';
import { useFocusEffect } from '@react-navigation/native';
import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { useToast } from '@/context/ToastContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';
import ScreenHeader from '@/components/ui/ScreenHeader';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import EmptyState from '@/components/ui/EmptyState';
import ConfirmModal from '@/components/ui/ConfirmModal';
import ListLoadMoreFooter from '@/components/ui/ListLoadMoreFooter';
import ListFetchBlocker from '@/components/ui/ListFetchBlocker';
import JournalActionsSheet from '@/components/journal/JournalActionsSheet';
import { LIST_PAGE_SIZE } from '@/constants/pagination';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { LIST_CARD_LAST_SHADOW, LIST_TABS_SCROLL_CLEARANCE, PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { t } from '@/i18n';
import { useActivePet } from '@/store/petStore';
import {
  getRecord,
  listRecordNotes,
  resolveRecord,
  reopenRecord,
  deleteRecord,
  updateNote,
} from '@/services/health';
import { parseAlert } from '@/services/reminders';
import {
  healthReminderTitle,
  removeHealthReminder,
  resolveEditableReminder,
  upsertHealthReminder,
  type HealthReminderDraft,
} from '@/services/healthReminder';
import { uploadHealthNotePhoto } from '@/services/storage';
import { pickImageFromCamera, pickImageFromLibrary } from '@/services/imagePicker';
import { presentPremiumLimitFromError } from '@/services/subscription';
import EditPhotoSheet from '@/components/health/EditPhotoSheet';
import ReminderPickerSheet from '@/components/health/ReminderPickerSheet';
import SavingOverlay from '@/components/ui/SavingOverlay';
import { getErrorMessage } from '@/services/errors';
import HealthReminderLine from '@/components/health/HealthReminderLine';
import { normalizeRouteParam } from '@/utils/routeParams';
import {
  formatNoteSectionDateLabel,
  getNoteLocalDateKey,
} from '@/utils/calendar';
import type { JournalDetail, JournalNote } from '@/types/api';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

const DESIGN_FOOTER_PAD_TOP = 12;
const DESIGN_FOOTER_PAD_H = 20;
const DESIGN_FOOTER_RADIUS = 24;
const DESIGN_SAVE_BUTTON_HEIGHT = 48;
const DESIGN_RESOLVED_TEXT_HEIGHT = 20;
const DESIGN_FOOTER_MIN_BOTTOM = 10;
const DESIGN_FOOTER_SAFE_GAP = 8;
/** Figma note card: 335×auto, r12, 14/16/20/16 padding, 12px inner gap, 160px image. */
const NOTE_CARD = {
  radius: 12,
  padTop: 14,
  padH: 16,
  padBottom: 20,
  innerGap: 12,
  imageHeight: 160,
  imageRadius: 12,
} as const;

type NoteListItem =
  | { type: 'header'; key: string; label: string; isFirst: boolean }
  | { type: 'note'; note: JournalNote };

export default function HealthDetailsScreen() {
  const { isRTL } = useLocale();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const copyAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);
  const toast = useToast();
  const router = useRouter();
  const { id, title: titleParam } = useLocalSearchParams<{ id: string; title?: string }>();
  const recordId = normalizeRouteParam(id);
  /** Passed from the list so the header never flashes «Topics» → record name. */
  const passedTitle = normalizeRouteParam(titleParam);
  const { activePetId } = useActivePet();
  const insets = useSafeAreaInsets();
  const { contentWidth } = useResponsiveLayout();

  const footerLayout = useMemo(
    () => {
      const padBottom =
        Math.max(insets.bottom, DESIGN_FOOTER_MIN_BOTTOM) + DESIGN_FOOTER_SAFE_GAP;
      return {
        padH: DESIGN_FOOTER_PAD_H,
        padTop: DESIGN_FOOTER_PAD_TOP,
        padBottom,
        buttonWidth: contentWidth,
        buttonHeight: DESIGN_SAVE_BUTTON_HEIGHT,
        buttonRadius: 12,
        footerRadius: DESIGN_FOOTER_RADIUS,
        resolvedTextHeight: DESIGN_RESOLVED_TEXT_HEIGHT,
      };
    },
    [contentWidth, insets.bottom],
  );

  const [record, setRecord] = useState<JournalDetail | null>(null);
  const [notes, setNotes] = useState<JournalNote[]>([]);
  const [notesHasMore, setNotesHasMore] = useState(false);
  const [notesLoadingMore, setNotesLoadingMore] = useState(false);
  const notesCursorRef = useRef<string | null>(null);
  const notesRef = useRef<JournalNote[]>([]);
  const notesLoadingMoreRef = useRef(false);
  const notesGenRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, true>>({});
  const [menuVisible, setMenuVisible] = useState(false);
  const [resolveVisible, setResolveVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [reopening, setReopening] = useState(false);
  const recordRef = useRef<JournalDetail | null>(null);
  recordRef.current = record;

  const applyNotesPage = useCallback((page: JournalNote[], append: boolean) => {
    const prev = append ? notesRef.current : [];
    const seen = new Set(prev.map((note) => note.id));
    const extra = append ? page.filter((note) => !seen.has(note.id)) : page;
    if (append && extra.length === 0) {
      setNotesHasMore(false);
      return;
    }
    const next = append ? [...prev, ...extra] : extra;
    notesRef.current = next;
    setNotes(next);
    notesCursorRef.current = next.length > 0 ? next[next.length - 1].id : null;
    setNotesHasMore(page.length === LIST_PAGE_SIZE);
  }, []);

  const patchNote = useCallback((noteId: string, patch: Partial<JournalNote>) => {
    const next = notesRef.current.map((note) => (note.id === noteId ? { ...note, ...patch } : note));
    notesRef.current = next;
    setNotes(next);
  }, []);

  const [photoNote, setPhotoNote] = useState<JournalNote | null>(null);
  const [reminderNote, setReminderNote] = useState<JournalNote | null>(null);
  const [reminderDraft, setReminderDraft] = useState<HealthReminderDraft | null>(null);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [noteSaving, setNoteSaving] = useState(false);

  const saveNotePhoto = useCallback(
    async (note: JournalNote, uri: string | null, mime: string | null) => {
      if (!activePetId || !recordId) return;
      setNoteSaving(true);
      try {
        const photoUrl = uri ? await uploadHealthNotePhoto(uri, mime) : null;
        if (uri && (!photoUrl || !photoUrl.startsWith('https://'))) {
          throw new Error('IMAGE_UPLOAD_FAILED');
        }
        await updateNote(activePetId, recordId, note.id, { photo_url: photoUrl });
        patchNote(note.id, { photo_url: photoUrl });
        setFailedPhotoIds((prev) => {
          if (!prev[note.id]) return prev;
          const next = { ...prev };
          delete next[note.id];
          return next;
        });
      } catch (err) {
        if (!presentPremiumLimitFromError(err)) toast.showError(getErrorMessage(err));
      } finally {
        setNoteSaving(false);
      }
    },
    [activePetId, patchNote, recordId, toast],
  );

  const handlePickedPhoto = useCallback(
    async (source: 'camera' | 'library') => {
      const note = photoNote;
      setPhotoNote(null);
      if (!note) return;
      const picked = source === 'camera' ? await pickImageFromCamera() : await pickImageFromLibrary();
      if (picked === 'denied') {
        Alert.alert(t('petOnboarding.photo_permission_title'), t('petOnboarding.photo_permission_body'));
        return;
      }
      if (picked?.uri) await saveNotePhoto(note, picked.uri, picked.mimeType);
    },
    [photoNote, saveNotePhoto],
  );

  const openReminder = useCallback(
    async (note: JournalNote) => {
      setPhotoNote(null);
      let draft: HealthReminderDraft | null = note.linked_reminder_date
        ? {
            date: note.linked_reminder_date,
            time: note.linked_reminder_time ?? '09:00',
            repeat: 'off',
            alert: 'off',
          }
        : null;
      let editingId = note.linked_reminder_id ?? null;
      if (activePetId && note.linked_reminder_id) {
        try {
          const reminder = await resolveEditableReminder(activePetId, note.linked_reminder_id);
          editingId = reminder.id;
          draft = {
            date: reminder.date,
            endDate: reminder.end_date ?? null,
            time: reminder.time,
            repeat: (reminder.repeat as HealthReminderDraft['repeat']) ?? 'off',
            alert: parseAlert(reminder.alert),
          };
        } catch {
          // Keep the date stored on the note.
        }
      }
      setEditingReminderId(editingId);
      setReminderDraft(draft);
      setReminderNote(note);
    },
    [activePetId],
  );

  const saveReminder = useCallback(
    async (draft: HealthReminderDraft) => {
      const note = reminderNote;
      if (!activePetId || !recordId || !note) return;
      setNoteSaving(true);
      try {
        const reminderId = await upsertHealthReminder(
          activePetId,
          draft,
          healthReminderTitle(note.text, record?.title),
          editingReminderId ?? note.linked_reminder_id,
        );
        await updateNote(activePetId, recordId, note.id, { linked_reminder_id: reminderId });
        patchNote(note.id, {
          linked_reminder_id: reminderId,
          linked_reminder_date: draft.date,
          linked_reminder_time: draft.time,
        });
      } catch (err) {
        if (!presentPremiumLimitFromError(err)) toast.showError(getErrorMessage(err));
      } finally {
        setNoteSaving(false);
      }
    },
    [activePetId, editingReminderId, patchNote, record?.title, recordId, reminderNote, toast],
  );

  const removeReminder = useCallback(async () => {
    const note = reminderNote;
    if (!activePetId || !recordId || !note) return;
    setReminderNote(null);
    setNoteSaving(true);
    try {
      const reminderId = editingReminderId ?? note.linked_reminder_id;
      if (reminderId) await removeHealthReminder(activePetId, reminderId);
      await updateNote(activePetId, recordId, note.id, { linked_reminder_id: null });
      patchNote(note.id, {
        linked_reminder_id: null,
        linked_reminder_date: null,
        linked_reminder_time: null,
      });
      setEditingReminderId(null);
      setReminderDraft(null);
    } catch (err) {
      if (!presentPremiumLimitFromError(err)) toast.showError(getErrorMessage(err));
    } finally {
      setNoteSaving(false);
    }
  }, [activePetId, editingReminderId, patchNote, recordId, reminderNote, toast]);

  const loadMoreNotes = useCallback(async () => {
    if (!activePetId || !recordId || notesLoadingMoreRef.current || !notesHasMore) return;
    if (!notesCursorRef.current) return;
    const gen = notesGenRef.current;
    notesLoadingMoreRef.current = true;
    setNotesLoadingMore(true);
    try {
      const page = await listRecordNotes(activePetId, recordId, {
        limit: LIST_PAGE_SIZE,
        cursor: notesCursorRef.current,
      });
      if (gen !== notesGenRef.current) return;
      applyNotesPage(page, true);
    } catch (err) {
      if (gen !== notesGenRef.current) return;
      toast.showError(getErrorMessage(err));
    } finally {
      if (gen !== notesGenRef.current) return;
      notesLoadingMoreRef.current = false;
      setNotesLoadingMore(false);
    }
  }, [activePetId, applyNotesPage, notesHasMore, recordId, toast]);

  useFocusEffect(
    useCallback(() => {
      const gen = ++notesGenRef.current;
      notesLoadingMoreRef.current = false;
      setNotesLoadingMore(false);

      (async () => {
        if (!activePetId || !recordId) {
          if (gen === notesGenRef.current) {
            setError(t('journal.not_found_subtitle'));
            setLoading(false);
          }
          return;
        }

        const showFullLoader = recordRef.current == null;
        if (showFullLoader && gen === notesGenRef.current) setLoading(true);

        try {
          if (gen === notesGenRef.current) setError(null);
          const detail = await getRecord(activePetId, recordId, {
            notes_limit: LIST_PAGE_SIZE,
          });
          if (gen !== notesGenRef.current) return;
          setRecord(detail);
          applyNotesPage(detail.notes ?? [], false);
        } catch (err) {
          if (gen !== notesGenRef.current) return;
          setError(getErrorMessage(err));
        } finally {
          if (gen !== notesGenRef.current) return;
          setLoading(false);
        }
      })();

      return () => {
        notesGenRef.current += 1;
        notesLoadingMoreRef.current = false;
      };
    }, [activePetId, applyNotesPage, recordId]),
  );

  const handleResolve = useCallback(async () => {
    if (!activePetId || !recordId || resolving) return;
    setResolving(true);
    try {
      await resolveRecord(activePetId, recordId);
      const detail = await getRecord(activePetId, recordId, { notes_limit: LIST_PAGE_SIZE });
      setRecord(detail);
      applyNotesPage(detail.notes ?? [], false);
      setResolveVisible(false);
      toast.show({ message: t('journal.resolved_toast') });
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setResolving(false);
    }
  }, [activePetId, applyNotesPage, recordId, resolving, toast]);

  const handleReopen = useCallback(async () => {
    if (!activePetId || !recordId || reopening) return;
    setReopening(true);
    try {
      await reopenRecord(activePetId, recordId);
      const detail = await getRecord(activePetId, recordId, { notes_limit: LIST_PAGE_SIZE });
      setRecord(detail);
      applyNotesPage(detail.notes ?? [], false);
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setReopening(false);
    }
  }, [activePetId, applyNotesPage, recordId, reopening, toast]);

  const handleDeleteRecord = useCallback(() => {
    if (!activePetId || !recordId) return;
    setDeleteVisible(false);
    toast.showUndo({
      message: t('journal.record_deleted'),
      onUndo: () => {},
      onCommit: async () => {
        try {
          await deleteRecord(activePetId, recordId);
          router.replace('/journal' as never);
        } catch (err) {
          toast.showError(getErrorMessage(err));
        }
      },
    });
  }, [activePetId, recordId, router, toast]);

  const openNote = useCallback(
    (noteId: string, open?: 'photo' | 'reminder' | 'focus') => {
      router.push({
        pathname: '/journal/edit-note',
        params: {
          recordId: recordId!,
          noteId,
          ...(open ? { open } : {}),
        },
      } as never);
    },
    [recordId, router],
  );

  const noteListItems = useMemo((): NoteListItem[] => {
    const items: NoteListItem[] = [];
    let lastDateKey = '';

    for (const note of notes) {
      const dateKey = getNoteLocalDateKey(note.created_at);
      if (dateKey && dateKey !== lastDateKey) {
        items.push({
          type: 'header',
          key: `header-${dateKey}`,
          label: formatNoteSectionDateLabel(note.created_at, {
            today: t('common.today'),
            yesterday: t('common.yesterday'),
          }),
          isFirst: items.length === 0,
        });
        lastDateKey = dateKey;
      }
      items.push({ type: 'note', note });
    }

    return items;
  }, [notes]);

  const listBlocked = notesLoadingMore || resolving || reopening;

  const renderNoteItem = useCallback(
    ({ item, index }: { item: NoteListItem; index: number }) => {
      if (item.type === 'header') {
        return (
          <Text
            style={[
              styles.dateHeader,
              copyAlign,
              item.isFirst ? styles.dateHeaderFirst : null,
            ]}
          >
            {item.label}
          </Text>
        );
      }

      const note = item.note;
      const canEdit = record?.status === 'active';
      const followedByNote = noteListItems[index + 1]?.type === 'note';
      return (
        <ListRowPressable
          style={[
            styles.noteCard,
            styles.shellLtr,
            followedByNote ? styles.noteCardSameDay : null,
            index === noteListItems.length - 1 ? styles.noteCardLast : null,
          ]}
          onPress={() => openNote(note.id)}
          accessibilityRole="button"
          accessibilityLabel={t('journal.edit_note')}
        >
          {note.photo_url && !failedPhotoIds[note.id] ? (
            <View style={styles.noteImageWrap}>
              <Image
                source={{ uri: note.photo_url }}
                style={styles.noteImage}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={note.id}
                onError={() =>
                  setFailedPhotoIds((prev) => ({ ...prev, [note.id]: true }))
                }
              />
            </View>
          ) : null}
          {note.text.trim() ? (
            <Text style={[styles.noteText, copyAlign]} numberOfLines={3}>
              {note.text.trim()}
            </Text>
          ) : null}
          {note.linked_reminder_date || note.linked_reminder_time ? (
            <View style={styles.reminderRow}>
              <HealthReminderLine
                date={note.linked_reminder_date}
                time={note.linked_reminder_time}
                style={copyAlign}
              />
            </View>
          ) : null}
          {canEdit ? (
            <View style={[styles.iconRow, rowDir]}>
              <TouchableOpacity
                onPress={() => {
                  setReminderNote(null);
                  setPhotoNote(note);
                }}
                hitSlop={8}
                activeOpacity={0.7}
                accessibilityLabel={t('petOnboarding.photo_sheet_title')}
              >
                <Ionicons name="image-outline" size={24} color={colors.secondaryText} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  void openReminder(note);
                }}
                hitSlop={8}
                activeOpacity={0.7}
                accessibilityLabel={t('journal.set_reminder')}
              >
                <Ionicons name="notifications-outline" size={24} color={colors.secondaryText} />
              </TouchableOpacity>
            </View>
          ) : null}
        </ListRowPressable>
      );
    },
    [
      colors.secondaryText,
      copyAlign,
      failedPhotoIds,
      noteListItems,
      openNote,
      openReminder,
      record?.status,
      rowDir,
      styles,
    ],
  );

  const headerTitle =
    (record?.title?.trim() || passedTitle || t('journal.title')).trim();

  const menuButton = record ? (
    <HeaderIconButton
      onPress={() => setMenuVisible(true)}
      accessibilityLabel={t('journal.entry_actions')}
    >
      <Ionicons name="ellipsis-horizontal" size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
    </HeaderIconButton>
  ) : undefined;

  if (loading) {
    return (
      <HeaderScrollLayout
        header={<ScreenHeader title={headerTitle} right={menuButton} fit="wrap" />}
        edges={['left', 'right']}
      >
        {({ paddingTop }) => (
          <View style={[styles.centered, { paddingTop }]}>
            <ActivityIndicator color={colors.primaryText} />
          </View>
        )}
      </HeaderScrollLayout>
    );
  }

  if (error || !record) {
    return (
      <HeaderScrollLayout header={<ScreenHeader title={headerTitle} fit="wrap" />} edges={['left', 'right']}>
        {({ paddingTop }) => (
          <View style={[styles.centered, { paddingTop }]}>
            <EmptyState
              title={t('journal.not_found_title')}
              subtitle={error ?? t('journal.not_found_subtitle')}
              actionTitle={t('reminders.back')}
              onAction={() => router.back()}
            />
          </View>
        )}
      </HeaderScrollLayout>
    );
  }

  const isActive = record.status === 'active';

  return (
    <>
      <HeaderScrollLayout
        header={<ScreenHeader title={headerTitle} right={menuButton} fit="wrap" />}
        edges={['left', 'right']}
        topFade={false}
        bottomFade={false}
        chromePaddingBottom={LIST_TABS_SCROLL_CLEARANCE}
        contentGap={16 - LIST_TABS_SCROLL_CLEARANCE}
      >
        {({ paddingTop, scrollMetricsProps }) => (
          <FlatList
            data={noteListItems}
            keyExtractor={(item) => (item.type === 'header' ? item.key : item.note.id)}
            renderItem={renderNoteItem}
            style={styles.scrollView}
            contentContainerStyle={[
              styles.content,
              { paddingTop },
              noteListItems.length === 0 ? styles.contentEmpty : null,
              { paddingBottom: 16 },
            ]}
            showsVerticalScrollIndicator={false}
            endFillColor={colors.background}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            automaticallyAdjustsScrollIndicatorInsets={false}
            onLayout={scrollMetricsProps.onLayout}
            onContentSizeChange={scrollMetricsProps.onContentSizeChange}
            onEndReached={() => {
              void loadMoreNotes();
            }}
            onEndReachedThreshold={0.35}
            ListEmptyComponent={
              !loading ? (
                <Text style={styles.emptyNotes}>
                  {isActive ? t('journal.no_notes_yet') : t('journal.no_notes_resolved')}
                </Text>
              ) : null
            }
            ListFooterComponent={
              <ListLoadMoreFooter loading={notesLoadingMore} hasMore={notesHasMore} />
            }
          />
        )}
      </HeaderScrollLayout>

      {isActive ? (
        <View
          style={[
            styles.footer,
            {
              paddingTop: footerLayout.padTop,
              paddingHorizontal: footerLayout.padH,
              paddingBottom: footerLayout.padBottom,
              borderTopLeftRadius: footerLayout.footerRadius,
              borderTopRightRadius: footerLayout.footerRadius,
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.addButton,
              {
                width: footerLayout.buttonWidth,
                height: footerLayout.buttonHeight,
                borderRadius: footerLayout.buttonRadius,
              },
            ]}
            activeOpacity={0.85}
            onPress={() =>
              router.push({ pathname: '/journal/add-note', params: { recordId: record.id } } as never)
            }
          >
            <Text style={styles.addText}>{t('journal.add_note')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View
          style={[
            styles.resolvedFooter,
            {
              paddingTop: footerLayout.padTop,
              paddingHorizontal: footerLayout.padH,
              paddingBottom: footerLayout.padBottom,
              borderTopLeftRadius: footerLayout.footerRadius,
              borderTopRightRadius: footerLayout.footerRadius,
            },
          ]}
        >
          <Text
            style={[
              styles.resolvedText,
              { minHeight: footerLayout.resolvedTextHeight },
            ]}
          >
            {t('journal.resolved_banner')}
          </Text>
        </View>
      )}

      <JournalActionsSheet
        visible={menuVisible}
        isResolved={!isActive}
        onClose={() => setMenuVisible(false)}
        onMarkResolved={() => setResolveVisible(true)}
        onReopen={() => {
          void handleReopen();
        }}
        onEditEntry={() =>
          router.push({ pathname: '/journal/add', params: { id: record.id } } as never)
        }
        onRemoveEntry={() => setDeleteVisible(true)}
      />

      <ConfirmModal
        visible={resolveVisible}
        title={t('journal.resolve_confirm_title')}
        message={t('journal.resolve_confirm_body')}
        confirmText={t('journal.resolve_confirm_button')}
        cancelText={t('common.cancel')}
        variant="primary"
        onCancel={() => {
          if (!resolving) setResolveVisible(false);
        }}
        onConfirm={() => {
          void handleResolve();
        }}
      />

      <ConfirmModal
        visible={deleteVisible}
        title={t('journal.delete_record_confirm_title')}
        message={t('journal.delete_record_confirm_body')}
        confirmText={t('common.delete')}
        onConfirm={handleDeleteRecord}
        onCancel={() => setDeleteVisible(false)}
      />

      <EditPhotoSheet
        visible={photoNote != null}
        hasPhoto={Boolean(photoNote?.photo_url)}
        onClose={() => setPhotoNote(null)}
        onTake={() => {
          void handlePickedPhoto('camera');
        }}
        onChoose={() => {
          void handlePickedPhoto('library');
        }}
        onRemove={
          photoNote?.photo_url
            ? () => {
                const note = photoNote;
                setPhotoNote(null);
                void saveNotePhoto(note, null, null);
              }
            : undefined
        }
      />

      <ReminderPickerSheet
        visible={reminderNote != null}
        initialDate={reminderDraft?.date}
        initialEndDate={reminderDraft?.endDate}
        initialTime={reminderDraft?.time}
        initialRepeat={reminderDraft?.repeat}
        initialAlert={reminderDraft?.alert}
        onClose={() => setReminderNote(null)}
        onConfirm={(draft) => {
          void saveReminder(draft);
        }}
        onRemove={editingReminderId ? () => { void removeReminder(); } : undefined}
      />

      <SavingOverlay visible={noteSaving} />
      <ListFetchBlocker visible={listBlocked} />
    </>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 0,
    backgroundColor: c.background,
  },
  contentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
    backgroundColor: c.background,
  },
  dateHeader: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    lineHeight: 20,
    color: c.secondaryText,
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: PAGE_HORIZONTAL_PADDING,
  },
  dateHeaderFirst: {
    marginTop: 0,
  },
  emptyNotes: {
    fontFamily: 'Rubik-Regular',
    fontSize: 15,
    lineHeight: 22,
    color: c.secondaryText,
    textAlign: 'center',
    alignSelf: 'center',
    maxWidth: 300,
  },
  shellLtr: {
    direction: 'ltr',
  },
  noteCard: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: c.surface,
    borderRadius: NOTE_CARD.radius,
    paddingTop: NOTE_CARD.padTop,
    paddingHorizontal: NOTE_CARD.padH,
    paddingBottom: NOTE_CARD.padBottom,
    marginBottom: 0,
    gap: NOTE_CARD.innerGap,
    shadowColor: '#2D2D2A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 20,
    boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
    elevation: 3,
  },
  noteCardSameDay: {
    marginBottom: 4,
  },
  noteCardLast: {
    ...LIST_CARD_LAST_SHADOW,
  },
  noteImageWrap: {
    width: '100%',
    height: NOTE_CARD.imageHeight,
    borderRadius: NOTE_CARD.imageRadius,
    overflow: 'hidden',
    backgroundColor: c.background,
  },
  noteImage: {
    width: '100%',
    height: '100%',
  },
  /** Up to 3 full lines (topic-body style) — no mid-line char truncate. */
  noteText: {
    width: '100%',
    alignSelf: 'stretch',
    fontFamily: 'Rubik-Regular',
    fontSize: 16,
    lineHeight: 24,
    color: c.primaryText,
  },
  reminderRow: {
    width: '100%',
    minHeight: 20,
  },
  iconRow: {
    alignItems: 'center',
    height: 24,
    gap: 16,
  },
  footer: {
    width: '100%',
    backgroundColor: c.panel,
    alignItems: 'center',
    justifyContent: 'flex-start',
    shadowColor: '#1E1E1E',
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    boxShadow: '0px -1px 8px rgba(30, 30, 30, 0.060)',
    elevation: 6,
  },
  addButton: {
    ...PRIMARY_BUTTON,
    backgroundColor: c.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    lineHeight: 24,
    color: c.surface,
    textAlign: 'center',
  },
  resolvedFooter: {
    width: '100%',
    backgroundColor: c.panel,
    alignItems: 'center',
    justifyContent: 'flex-start',
    shadowColor: '#1E1E1E',
    shadowOffset: { width: 0, height: -1 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    boxShadow: '0px -1px 8px rgba(30, 30, 30, 0.060)',
    elevation: 6,
  },
  resolvedText: {
    width: '100%',
    fontFamily: 'Rubik-Regular',
    fontSize: 14,
    lineHeight: 20,
    color: c.primaryText,
    textAlign: 'center',
    textAlignVertical: 'center',
  },
});
