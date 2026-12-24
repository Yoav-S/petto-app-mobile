import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { pickImageFromCamera, pickImageFromLibrary } from '@/services/imagePicker';
import {
  useFocusEffect,
  useNavigation,
  usePreventRemove,
  type NavigationProp,
  type ParamListBase,
} from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing, type ThemeColors } from '@/constants/theme';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { centeredInputText, NAME_FIELD_TEXT } from '@/constants/textField';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import AppTextInput from '@/components/ui/AppTextInput';
import ScreenHeader from '@/components/ui/ScreenHeader';
import EmptyState from '@/components/ui/EmptyState';
import ConfirmModal from '@/components/ui/ConfirmModal';
import SavingOverlay from '@/components/ui/SavingOverlay';
import BirthDatePickerSheet from '@/components/onboarding/BirthDatePickerSheet';
import EditPhotoSheet from '@/components/health/EditPhotoSheet';
import VaccinePhotoViewer from '@/components/vaccines/VaccinePhotoViewer';
import VaccineClinicField from '@/components/vaccines/VaccineClinicField';
import { HOME_CATEGORY_ICONS } from '@/components/home/categoryIcons';
import { t } from '@/i18n';
import { useActivePet } from '@/store/petStore';
import { updateVaccination, deleteVaccination } from '@/services/vaccines';
import { uploadImage } from '@/services/storage';
import { getErrorMessage } from '@/services/errors';
import { addYearsToIsoDate, formatDisplayDate, isIsoDateAfter, parseIsoDate, todayIsoDate } from '@/utils/calendar';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import { useKeyboardOpen } from '@/components/ui/keyboardUtils';
import { useVaccinationQuery } from '@/hooks/useCachedQueries';
import { queryClient } from '@/services/queryClient';
import { queryKeys } from '@/services/queryKeys';
import type { Vaccination } from '@/types/api';
import { useLocale } from '@/context/LocaleContext';
import StartLabel from '@/components/ui/StartLabel';
import { headerRowDirection, inputStart, ltrLock, textAlignStart, textEnd } from '@/utils/rtl';

type PickerTarget = 'date' | 'next' | null;

/** Delete label row height estimate for fit check. */
const DELETE_ROW_H = 42;
/** Gap under delete above the home indicator / keyboard Done bar. */
const DELETE_BOTTOM_GAP = 22;
const CONTENT_TOP_PAD = 16;

type PendingLeave = Parameters<Parameters<typeof usePreventRemove>[1]>[0]['data']['action'];

export default function VaccineDetailsScreen() {
  const router = useRouter();
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { activePetId } = useActivePet();
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const align = textAlignStart();
  /** Gap under delete; SafeAreaView already handles the home indicator. */
  const deleteBottomPad = DELETE_BOTTOM_GAP;

  const [vaccine, setVaccine] = useState<Vaccination | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState('');
  const [clinic, setClinic] = useState('');
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [uploading, setUploading] = useState(false);
  /** Only set while a pending field edit is being flushed on the way out. */
  const [flushing, setFlushing] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [bodyH, setBodyH] = useState(0);
  const [formH, setFormH] = useState(0);
  const keyboardOpen = useKeyboardOpen();
  const deleteAnchorRef = useRef<View>(null);
  const {
    scrollRef,
    contentPaddingBottom,
    keyboardScrollRoom,
    onScroll,
    onInputFocus,
  } = useKeyboardAwareScroll(deleteBottomPad, {
    bottomAnchorRef: deleteAnchorRef,
    bottomClearance: DELETE_BOTTOM_GAP,
    autoScrollOnFocus: false,
  });

  /** Pin delete to bottom when the form fits on screen. */
  const needsScroll =
    bodyH > 0 && formH > 0 && formH + DELETE_ROW_H + deleteBottomPad > bodyH + 1;
  const pinDeleteToBottom = !needsScroll;
  const canScroll = keyboardOpen || needsScroll;
  const pinPanelMinHeight =
    pinDeleteToBottom && bodyH > 0
      ? bodyH - CONTENT_TOP_PAD - contentPaddingBottom
      : undefined;

  useEffect(() => {
    if (canScroll) return;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [canScroll, scrollRef]);

  const query = useVaccinationQuery(activePetId, id);
  const loading = query.isLoading && !query.data && !vaccine;

  useEffect(() => {
    if (!query.data) return;
    setVaccine(query.data);
    setName(query.data.name);
    setClinic(query.data.vet_clinic ?? '');
    setNotFound(false);
  }, [query.data]);

  useEffect(() => {
    if (query.isError && !query.data) setNotFound(true);
  }, [query.isError, query.data]);

  useFocusEffect(
    useCallback(() => {
      void query.refetch();
    }, [query.refetch]),
  );

  const save = useCallback(
    async (patch: Partial<Vaccination>) => {
      if (!activePetId || !id) return;
      // Optimistic local update.
      setVaccine((prev) => (prev ? { ...prev, ...patch } : prev));
      try {
        const updated = await updateVaccination(activePetId, id, patch);
        setVaccine(updated);
        queryClient.setQueryData(queryKeys.vaccinations.detail(activePetId, id), updated);
      } catch (err) {
        toast.showError(getErrorMessage(err));
        void query.refetch();
      }
    },
    [activePetId, id, query.refetch, toast],
  );

  const handleNameBlur = () => {
    const trimmed = name.trim();
    if (!vaccine || trimmed.length === 0 || trimmed === vaccine.name) {
      setName(vaccine?.name ?? '');
      return;
    }
    save({ name: trimmed });
  };

  const handleClinicBlur = () => {
    const trimmed = clinic.trim();
    if (!vaccine || trimmed === (vaccine.vet_clinic ?? '')) return;
    save({ vet_clinic: trimmed || null });
  };

  const trimmedName = name.trim();
  const trimmedClinic = clinic.trim();
  const fieldsDirty = Boolean(
    vaccine &&
      ((trimmedName.length > 0 && trimmedName !== vaccine.name) ||
        trimmedClinic !== (vaccine.vet_clinic ?? '')),
  );

  /** Leaving stores first: the veil blocks the screen only for that write. */
  const flushFields = useCallback(async () => {
    if (!vaccine) return;
    const patch: Partial<Vaccination> = {};
    const nextName = name.trim();
    if (nextName.length > 0 && nextName !== vaccine.name) patch.name = nextName;
    const nextClinic = clinic.trim();
    if (nextClinic !== (vaccine.vet_clinic ?? '')) patch.vet_clinic = nextClinic || null;
    if (Object.keys(patch).length === 0) return;
    await save(patch);
  }, [clinic, name, save, vaccine]);

  usePreventRemove(fieldsDirty && pendingLeave == null, ({ data }) => {
    void (async () => {
      setFlushing(true);
      try {
        await flushFields();
      } finally {
        setFlushing(false);
      }
      setPendingLeave(data.action);
    })();
  });

  useEffect(() => {
    if (!pendingLeave) return;
    navigation.dispatch(pendingLeave);
  }, [navigation, pendingLeave]);

  const openPhotoSheet = () => {
    setPicker(null);
    setViewerVisible(false);
    setDeleteVisible(false);
    setPhotoSheetVisible(true);
  };

  const pickImage = async (source: 'camera' | 'library') => {
    setPhotoSheetVisible(false);
    const picked =
      source === 'camera' ? await pickImageFromCamera() : await pickImageFromLibrary();
    if (picked === 'denied') {
      Alert.alert(
        source === 'camera'
          ? t('petOnboarding.photo_camera_permission_title')
          : t('petOnboarding.photo_permission_title'),
        source === 'camera'
          ? t('petOnboarding.photo_camera_permission_body')
          : t('petOnboarding.photo_permission_body'),
      );
      return;
    }
    if (!picked?.uri) return;
    try {
      setUploading(true);
      const url = await uploadImage(picked.uri, 'vaccines', picked.mimeType);
      if (!url.startsWith('https://')) {
        throw new Error('IMAGE_UPLOAD_FAILED');
      }
      await save({ photo_url: url });
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = () => {
    if (!activePetId || !id) return;
    setDeleteVisible(false);
    /** Pending edits die with the vaccine — never flush them on the way out. */
    setName(vaccine?.name ?? '');
    setClinic(vaccine?.vet_clinic ?? '');
    toast.showUndo({
      message: t('vaccines.deleted'),
      onUndo: () => {},
      onCommit: async () => {
        try {
          await deleteVaccination(activePetId, id);
          router.back();
        } catch (err) {
          toast.showError(getErrorMessage(err));
        }
      },
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <ScreenHeader title={t('vaccines.details_title')} />
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primaryText} />
        </View>
      </SafeAreaView>
    );
  }

  if (notFound || !vaccine) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <ScreenHeader title={t('vaccines.details_title')} />
        <View style={styles.centered}>
          <EmptyState
            title={t('vaccines.not_found_title')}
            subtitle={t('vaccines.not_found_subtitle')}
            actionTitle={t('reminders.back')}
            onAction={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const formFields = (
    <View
      onLayout={(e) => setFormH(e.nativeEvent.layout.height)}
    >
      {/* Name */}
      <View style={[styles.card, styles.nameCard]}>
        <AppTextInput
          style={[styles.nameInput, inputStart()]}
          value={name}
          onChangeText={setName}
          onBlur={handleNameBlur}
          onFocus={onInputFocus}
          placeholder={t('vaccines.field_name')}
          placeholderTextColor={colors.secondaryText}
          textAlignVertical="center"
        />
      </View>

      {/* Dates */}
      <View style={styles.card}>
        <TouchableOpacity
          style={[styles.dateRow, rowDir]}
          onPress={() => {
            setPhotoSheetVisible(false);
            setViewerVisible(false);
            setDeleteVisible(false);
            setPicker('date');
          }}
          activeOpacity={0.6}
        >
          <Text style={[styles.dateRowLabel, align]}>{t('vaccines.vaccinated_on')}</Text>
          <Text style={[styles.dateRowValue, { textAlign: textEnd() }]}>{formatDisplayDate(vaccine.date)}</Text>
        </TouchableOpacity>
        <View style={styles.divider} />
        <TouchableOpacity
          style={[styles.dateRow, rowDir]}
          onPress={() => {
            setPhotoSheetVisible(false);
            setViewerVisible(false);
            setDeleteVisible(false);
            setPicker('next');
          }}
          activeOpacity={0.6}
        >
          <Text style={[styles.dateRowLabel, align]}>{t('vaccines.valid_until')}</Text>
          <Text style={[styles.dateRowValue, { textAlign: textEnd() }, !vaccine.next_date && styles.dateRowPlaceholder]}>
            {vaccine.next_date
              ? formatDisplayDate(vaccine.next_date)
              : t('vaccines.field_next_placeholder')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Proof photo */}
      <View style={styles.card}>
        <StartLabel style={styles.sectionLabel}>{t('vaccines.proof_photo')}</StartLabel>
        {vaccine.photo_url ? (
          <View style={[styles.photoWrap, ltrLock()]}>
            <TouchableOpacity activeOpacity={0.9} onPress={openPhotoSheet} style={styles.photoTouchable}>
              <Image source={{ uri: vaccine.photo_url }} style={styles.photo} contentFit="cover" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.expandButton, isRTL ? styles.expandButtonRtl : styles.expandButtonLtr]}
              onPress={() => {
                setPhotoSheetVisible(false);
                setPicker(null);
                setDeleteVisible(false);
                setViewerVisible(true);
              }}
              hitSlop={8}
            >
              <Ionicons name="expand-outline" size={18} color={colors.primaryText} />
            </TouchableOpacity>
            {uploading ? (
              <View style={styles.photoOverlay}>
                <ActivityIndicator color={colors.surface} />
              </View>
            ) : null}
          </View>
        ) : (
          <TouchableOpacity style={styles.photoPlaceholder} onPress={openPhotoSheet} activeOpacity={0.7}>
            {uploading ? (
              <ActivityIndicator color={colors.secondaryText} />
            ) : (
              <>
                <Image
                  source={HOME_CATEGORY_ICONS.vaccines}
                  style={styles.defaultPhoto}
                  contentFit="contain"
                />
                <Text style={styles.photoPlaceholderText}>{t('vaccines.add_photo')}</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      <VaccineClinicField
        value={clinic}
        onChangeText={setClinic}
        onBlur={handleClinicBlur}
        onFocus={onInputFocus}
        style={styles.clinicCard}
      />
    </View>
  );

  const deleteButton = (
    <TouchableOpacity
      style={styles.deleteButton}
      onPress={() => {
        setPhotoSheetVisible(false);
        setPicker(null);
        setViewerVisible(false);
        setDeleteVisible(true);
      }}
      activeOpacity={0.7}
    >
      <Text style={styles.deleteText}>{t('vaccines.delete')}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScreenHeader title={t('vaccines.details_title')} />

      <View
        style={styles.flex}
        onLayout={(e) => setBodyH(e.nativeEvent.layout.height)}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: contentPaddingBottom },
          ]}
          scrollEnabled={canScroll}
          bounces={canScroll}
          alwaysBounceVertical={false}
          overScrollMode={canScroll ? 'auto' : 'never'}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
        >
          {pinDeleteToBottom ? (
            <View style={pinPanelMinHeight ? { minHeight: pinPanelMinHeight } : undefined}>
              {formFields}
              <View style={styles.deletePinned} />
              <View ref={deleteAnchorRef} collapsable={false}>
                {deleteButton}
              </View>
            </View>
          ) : (
            <>
              {formFields}
              <View ref={deleteAnchorRef} collapsable={false} style={styles.deleteAfterForm}>
                {deleteButton}
              </View>
            </>
          )}
          {keyboardScrollRoom > 0 ? (
            <View style={{ height: keyboardScrollRoom }} />
          ) : null}
        </ScrollView>
      </View>

      <BirthDatePickerSheet
        visible={picker === 'date'}
        initialDate={parseIsoDate(vaccine.date)}
        onClose={() => setPicker(null)}
        onConfirm={(iso) => {
          setPicker(null);
          if (isIsoDateAfter(iso, todayIsoDate())) {
            toast.showError(t('errors.vaccination_date_in_future'));
            return;
          }
          if (iso === vaccine.date) return;
          const patch: Partial<Vaccination> = { date: iso };
          if (vaccine.next_date && iso > vaccine.next_date) {
            patch.next_date = addYearsToIsoDate(iso, 1);
          }
          save(patch);
        }}
        title={t('vaccines.vaccinated_on')}
        confirmLabel={t('common.save')}
      />
      <BirthDatePickerSheet
        visible={picker === 'next'}
        initialDate={parseIsoDate(vaccine.next_date ?? null)}
        allowFuture
        minDate={vaccine.date}
        onClose={() => setPicker(null)}
        onConfirm={(iso) => {
          setPicker(null);
          if (iso !== vaccine.next_date) save({ next_date: iso });
        }}
        title={t('vaccines.valid_until')}
        confirmLabel={t('common.save')}
      />

      <ConfirmModal
        visible={deleteVisible}
        title={t('vaccines.delete_confirm_title')}
        message={t('vaccines.delete_confirm_body')}
        confirmText={t('common.delete')}
        onConfirm={handleDelete}
        onCancel={() => setDeleteVisible(false)}
      />

      <EditPhotoSheet
        visible={photoSheetVisible}
        hasPhoto={Boolean(vaccine.photo_url)}
        onClose={() => setPhotoSheetVisible(false)}
        onTake={() => pickImage('camera')}
        onChoose={() => pickImage('library')}
      />

      <VaccinePhotoViewer
        visible={viewerVisible}
        uri={vaccine.photo_url}
        onClose={() => setViewerVisible(false)}
      />

      <SavingOverlay visible={flushing} />
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: c.background,
  },
  flex: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: PAGE_HORIZONTAL_PADDING,
    paddingTop: CONTENT_TOP_PAD,
  },
  scrollContentGrow: {
    flexGrow: 1,
  },
  fitBody: {
    flex: 1,
  },
  deletePinned: {
    flex: 1,
    minHeight: 8,
  },
  deleteAfterForm: {
    marginTop: Spacing.lg,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.050)',
    elevation: 2,
  },
  nameCard: {
    minHeight: 52,
    justifyContent: 'center',
  },
  nameInput: {
    ...centeredInputText({
      ...NAME_FIELD_TEXT,
      color: c.primaryText,
    }),
  },
  dateRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    gap: Spacing.md,
  },
  dateRowLabel: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    color: c.primaryText,
    flex: 1,
  },
  dateRowValue: {
    fontFamily: 'Rubik-Regular',
    fontSize: 16,
    color: c.primaryText,
  },
  dateRowPlaceholder: {
    color: c.secondaryText,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginVertical: Spacing.xs,
  },
  sectionLabel: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    color: c.primaryText,
    marginBottom: Spacing.md,
  },
  photoWrap: {
    position: 'relative',
  },
  photoTouchable: {
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    aspectRatio: 1.6,
    borderRadius: Radius.md,
    backgroundColor: c.background,
  },
  expandButton: {
    position: 'absolute',
    top: Spacing.sm,
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: c.photoChip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandButtonLtr: {
    right: Spacing.sm,
  },
  expandButtonRtl: {
    left: Spacing.sm,
  },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlaceholder: {
    borderRadius: Radius.md,
    aspectRatio: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.category.vaccinesBg,
  },
  defaultPhoto: {
    width: 48,
    height: 48,
  },
  photoPlaceholderText: {
    fontFamily: 'Rubik-Regular',
    fontSize: 14,
    color: c.secondaryText,
    marginTop: Spacing.sm,
  },
  clinicCard: {
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: 0,
    minHeight: 78,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.050)',
    elevation: 2,
  },
  deleteButton: {
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  deleteText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    lineHeight: 18,
    color: c.error,
  },
});
