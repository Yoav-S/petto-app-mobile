import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pencil, Settings } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EDGE_TO_EDGE_MODAL_PROPS } from '@/constants/modalProps';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import AppTextInput from '@/components/ui/AppTextInput';
import { t } from '@/i18n';
import {
  confirmAccountEmail,
  deleteAccount,
  fetchAccount,
  sendAccountEmailOtp,
  updateAccount,
} from '@/services/auth';
import { getErrorMessage } from '@/services/errors';
import { pickImageFromCamera, pickImageFromLibrary } from '@/services/imagePicker';
import { uploadAccountPhoto } from '@/services/storage';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useSettledModalVisible } from '@/components/ui/BottomSheetModal';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import HeaderScrollLayout from '@/components/ui/HeaderScrollLayout';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import { HealthFormScreen } from '@/components/health/HealthKeyboardFooter';
import EditPhotoSheet from '@/components/health/EditPhotoSheet';
import { OnboardingPhotoAdd } from '@/components/brand/onboarding';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import HeaderTitle, { TITLE_FROM_ARROW } from '@/components/ui/HeaderTitle';
import { useLocale } from '@/context/LocaleContext';
import { chevronBackIcon, chevronForwardIcon, headerRowDirection, modalDirection, textAlignStart } from '@/utils/rtl';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHOTO_SIZE = 128;
/** Space under the status bar, then the 32px title row, then the card’s bottom padding. */
const PROFILE_HEADER_GAP = 10;
const PROFILE_HEADER_ROW = 32;
const PROFILE_HEADER_BOTTOM = 22;

function MyProfileHeader() {
  const router = useRouter();
  const { isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);

  return (
    <View style={[styles.profileHeader, { paddingTop: insets.top + PROFILE_HEADER_GAP }]}>
      <View style={[styles.profileTitleRow, headerRowDirection(isRTL)]}>
        <HeaderIconButton
          onPress={() => router.back()}
          accessibilityLabel={t('petOnboarding.back')}
        >
          <Ionicons name={chevronBackIcon()} size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
        </HeaderIconButton>
        <View style={styles.profileTitleSlot}>
          <HeaderTitle hasTrailing>{t('settings.my_profile')}</HeaderTitle>
        </View>
        <HeaderIconButton
          onPress={() => router.push('/settings' as never)}
          accessibilityLabel={t('home.settings')}
        >
          <Settings size={22} color={colors.primaryText} />
        </HeaderIconButton>
      </View>
    </View>
  );
}

type Draft = {
  name: string;
  phone: string;
  email: string;
  remotePhoto: string | null;
  localPhoto: string | null;
  photoMime: string | null;
  photoRemoved: boolean;
};

export default function AccountSettingsScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const { isRTL } = useLocale();
  const labelAlign = textAlignStart();
  const { user, signOut, markAccountName, markAccountPhoto } = useAuth();
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const toast = useToast();
  const { scrollRef, onScroll, onInputFocus } = useKeyboardAwareScroll(0);

  const [name, setName] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState('');
  const [remotePhoto, setRemotePhoto] = useState<string | null>(null);
  const [localPhoto, setLocalPhoto] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);

  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [otpVisible, setOtpVisible] = useState(false);
  const otpPresented = useSettledModalVisible(otpVisible);
  const [otp, setOtp] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const readyRef = useRef(false);

  const committed = useRef({
    name: '',
    phone: '',
    email: (user?.email ?? '').trim().toLowerCase(),
    photo: null as string | null,
  });
  const draft = useRef<Draft>({
    name: '',
    phone: '',
    email: user?.email ?? '',
    remotePhoto: null,
    localPhoto: null,
    photoMime: null,
    photoRemoved: false,
  });
  const saveQueue = useRef(Promise.resolve());
  const leavingRef = useRef(false);
  const deletingRef = useRef(false);

  draft.current = {
    name,
    phone,
    email,
    remotePhoto,
    localPhoto,
    photoMime,
    photoRemoved,
  };

  useEffect(() => {
    let active = true;
    fetchAccount()
      .then((profile) => {
        if (!active) return;
        const nextName = profile.name ?? '';
        const nextPhone = profile.phone ?? '';
        const nextEmail = profile.email;
        const nextPhoto = profile.photo_url ?? null;
        setName(nextName);
        setPhone(nextPhone);
        setEmail(nextEmail);
        setRemotePhoto(nextPhoto);
        committed.current = {
          name: nextName.trim(),
          phone: nextPhone.trim(),
          email: nextEmail.trim().toLowerCase(),
          photo: nextPhoto,
        };
        readyRef.current = true;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const shownPhoto = localPhoto ?? (photoRemoved ? null : remotePhoto);

  const enqueue = (task: () => Promise<void>) => {
    saveQueue.current = saveQueue.current.then(task, task);
    return saveQueue.current;
  };

  const commitProfile = (source: Draft = draft.current) =>
    enqueue(async () => {
      if (!readyRef.current) return;
      const nextName = source.name.trim();
      if (!nextName) {
        setName(committed.current.name);
        return;
      }
      let photoUrl: string | null = source.photoRemoved ? null : source.remotePhoto;
      if (source.localPhoto) {
        photoUrl = await uploadAccountPhoto(source.localPhoto, source.photoMime);
        if (!photoUrl.startsWith('https://')) {
          throw new Error('IMAGE_UPLOAD_FAILED');
        }
      }
      const nextPhone = source.phone.trim();
      if (
        nextName === committed.current.name &&
        nextPhone === committed.current.phone &&
        photoUrl === committed.current.photo
      ) {
        return;
      }
      const profile = await updateAccount({
        name: nextName,
        phone: nextPhone || null,
        photo_url: photoUrl,
      });
      committed.current = {
        ...committed.current,
        name: (profile.name ?? nextName).trim(),
        phone: (profile.phone ?? '').trim(),
        photo: profile.photo_url ?? null,
      };
      markAccountName(profile.name ?? nextName);
      markAccountPhoto(profile.photo_url ?? null);
      setRemotePhoto(profile.photo_url ?? null);
      setLocalPhoto(null);
      setPhotoRemoved(false);
      setPhone(profile.phone ?? '');
    });

  const commitProfileRef = useRef(commitProfile);
  commitProfileRef.current = commitProfile;

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (leavingRef.current || deletingRef.current || !readyRef.current) return;
      const source = draft.current;
      const nextName = source.name.trim();
      const nextPhone = source.phone.trim();
      const dirty =
        Boolean(nextName) &&
        (nextName !== committed.current.name ||
          nextPhone !== committed.current.phone ||
          Boolean(source.localPhoto) ||
          source.photoRemoved);
      if (!dirty) return;
      event.preventDefault();
      leavingRef.current = true;
      void commitProfileRef
        .current(source)
        .catch((err) => {
          leavingRef.current = false;
          toast.showError(getErrorMessage(err));
        })
        .then(() => {
          if (leavingRef.current) navigation.dispatch(event.data.action);
        });
    });
    return unsubscribe;
  }, [navigation, toast]);

  const commitEmail = async () => {
    const nextEmail = draft.current.email.trim().toLowerCase();
    if (nextEmail === committed.current.email) return;
    if (!EMAIL_RE.test(nextEmail)) {
      toast.showError(t('errors.invalid_email'));
      setEmail(committed.current.email);
      return;
    }
    try {
      await commitProfile();
      await sendAccountEmailOtp(nextEmail);
      setOtp('');
      setOtpVisible(true);
    } catch (err) {
      toast.showError(getErrorMessage(err));
    }
  };

  const pickImage = async (source: 'camera' | 'library') => {
    setPhotoSheetVisible(false);
    const options = { allowsEditing: true, aspect: [1, 1] as [number, number] };
    const picked =
      source === 'camera'
        ? await pickImageFromCamera(options)
        : await pickImageFromLibrary(options);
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
    const next: Draft = {
      ...draft.current,
      localPhoto: picked.uri,
      photoMime: picked.mimeType,
      photoRemoved: false,
    };
    setLocalPhoto(picked.uri);
    setPhotoMime(picked.mimeType);
    setPhotoRemoved(false);
    void commitProfile(next).catch((err) => toast.showError(getErrorMessage(err)));
  };

  const removePhoto = () => {
    setPhotoSheetVisible(false);
    const next: Draft = {
      ...draft.current,
      localPhoto: null,
      photoRemoved: true,
    };
    setLocalPhoto(null);
    setPhotoRemoved(true);
    void commitProfile(next).catch((err) => toast.showError(getErrorMessage(err)));
  };

  const cancelEmailChange = () => {
    setOtpVisible(false);
    setOtp('');
    setEmail(committed.current.email);
  };

  const confirmEmail = async () => {
    const code = otp.trim();
    if (code.length !== 6 || savingEmail) return;
    try {
      setSavingEmail(true);
      const profile = await confirmAccountEmail(draft.current.email.trim().toLowerCase(), code);
      committed.current = { ...committed.current, email: profile.email.trim().toLowerCase() };
      setEmail(profile.email);
      setOtpVisible(false);
      setOtp('');
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleDelete = async () => {
    setConfirmVisible(false);
    deletingRef.current = true;
    try {
      setDeleting(true);
      await deleteAccount();
      await signOut();
    } catch (err) {
      deletingRef.current = false;
      setDeleting(false);
      toast.showError(getErrorMessage(err));
    }
  };

  return (
    <>
      <HeaderScrollLayout
        header={<MyProfileHeader />}
        edges={['left', 'right']}
        bottomFade
        fadeMode="form"
        contentGap={16}
        chromePaddingBottom={0}
      >
        {({ paddingTop }) => (
          <HealthFormScreen
            scrollRef={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={16}
            scrollInsetTop={paddingTop}
            contentContainerStyle={styles.form}
            footer={{
              label: t('settings.delete_account'),
              tone: 'destructive-text',
              loading: deleting,
              disabled: !committed.current.email || deleting,
              onPress: () => setConfirmVisible(true),
            }}
          >
            <Pressable
              onPress={() => setPhotoSheetVisible(true)}
              style={styles.photo}
              accessibilityRole="button"
              accessibilityLabel={shownPhoto ? t('settings.change_photo') : t('pets.add_photo')}
            >
              {shownPhoto ? (
                <Image source={{ uri: shownPhoto }} style={styles.photoImage} contentFit="cover" />
              ) : (
                <OnboardingPhotoAdd width={PHOTO_SIZE} height={PHOTO_SIZE} />
              )}
              <View style={[styles.photoEdit, isRTL ? styles.photoEditRtl : styles.photoEditLtr]} pointerEvents="none">
                <Pencil size={16} color={colors.primaryText} strokeWidth={1} />
              </View>
            </Pressable>

            <AppTextInput
              value={name}
              onChangeText={setName}
              onFocus={onInputFocus}
              onBlur={() => {
                void commitProfile().catch((err) => toast.showError(getErrorMessage(err)));
              }}
              placeholder={t('settings.account_name_placeholder')}
              placeholderTextColor={colors.secondaryText}
              style={styles.nameInput}
              autoCapitalize="words"
            />

            <View style={styles.tallField}>
              <Text style={[styles.fieldLabel, labelAlign]}>{t('settings.account_email')}</Text>
              <AppTextInput
                value={email}
                onChangeText={setEmail}
                onFocus={onInputFocus}
                onBlur={() => {
                  Keyboard.dismiss();
                  void commitEmail();
                }}
                placeholder="example@gmail.com"
                placeholderTextColor={colors.secondaryText}
                style={styles.fieldValue}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
              />
            </View>

            <Pressable
              onPress={() => router.push('/lost-found' as never)}
              style={[styles.lostFoundRow, headerRowDirection(isRTL)]}
              accessibilityRole="button"
              accessibilityLabel={t('lostFound.title')}
            >
              <Text style={[styles.lostFoundLabel, labelAlign]}>{t('lostFound.title')}</Text>
              <Ionicons name={chevronForwardIcon()} size={24} color={colors.primaryText} />
            </Pressable>

            <View style={styles.tallField}>
              <Text style={[styles.fieldLabel, labelAlign]}>{t('settings.account_phone')}</Text>
              <AppTextInput
                value={phone}
                onChangeText={setPhone}
                onFocus={onInputFocus}
                onBlur={() => {
                  void commitProfile().catch((err) => toast.showError(getErrorMessage(err)));
                }}
                placeholder={t('settings.account_phone_placeholder')}
                placeholderTextColor={colors.secondaryText}
                style={styles.fieldValue}
                keyboardType="phone-pad"
              />
            </View>
          </HealthFormScreen>
        )}
      </HeaderScrollLayout>

      <EditPhotoSheet
        visible={photoSheetVisible}
        onClose={() => setPhotoSheetVisible(false)}
        onTake={() => void pickImage('camera')}
        onChoose={() => void pickImage('library')}
        onRemove={shownPhoto ? removePhoto : undefined}
      />

      <ConfirmModal
        visible={confirmVisible}
        title={t('settings.delete_account_confirm_title')}
        message={t('settings.delete_account_confirm_body')}
        confirmText={t('common.delete')}
        variant="danger"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmVisible(false)}
      />

      <Modal
        {...EDGE_TO_EDGE_MODAL_PROPS}
        visible={otpPresented}
        animationType="fade"
        onRequestClose={cancelEmailChange}
      >
        <KeyboardAvoidingView
          style={[styles.otpBackdrop, modalDirection(isRTL)]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              cancelEmailChange();
            }}
          />
          <View style={styles.otpCard}>
            <Text style={[styles.otpTitle, labelAlign]}>{t('settings.account_email_otp_title')}</Text>
            <Text style={[styles.otpBody, labelAlign]}>{t('settings.account_email_otp_body')}</Text>
            <AppTextInput
              value={otp}
              onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              style={[styles.otpInput, { textAlign: 'center', writingDirection: 'ltr' }]}
              placeholder="000000"
              placeholderTextColor={colors.secondaryText}
            />
            <TouchableOpacity
              style={[styles.saveButton, otp.trim().length !== 6 && styles.saveDisabled]}
              onPress={() => {
                Keyboard.dismiss();
                void confirmEmail();
              }}
              disabled={otp.trim().length !== 6 || savingEmail}
            >
              {savingEmail ? (
                <ActivityIndicator color={colors.button.primaryText} />
              ) : (
                <Text style={styles.saveLabel}>{t('common.save')}</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={cancelEmailChange} style={styles.otpCancel}>
              <Text style={[styles.otpCancelLabel, labelAlign]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    profileHeader: {
      paddingBottom: PROFILE_HEADER_BOTTOM,
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      backgroundColor: c.surface,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0x14 / 255,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.078)',
      elevation: 4,
    },
    profileTitleRow: {
      minHeight: PROFILE_HEADER_ROW,
      alignItems: 'center',
      gap: TITLE_FROM_ARROW,
    },
    profileTitleSlot: {
      flex: 1,
      minWidth: 0,
    },
    form: {
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      gap: 22,
      alignItems: 'center',
    },
    photo: {
      width: PHOTO_SIZE,
      height: PHOTO_SIZE,
      borderRadius: 22,
      backgroundColor: c.surface,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 20 / 255,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.078)',
      elevation: 4,
    },
    photoImage: {
      width: PHOTO_SIZE,
      height: PHOTO_SIZE,
      borderRadius: 22,
    },
    photoEdit: {
      position: 'absolute',
      bottom: 8,
      width: 24,
      height: 24,
      padding: 4,
      borderRadius: 6,
      backgroundColor: c.background,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#1F1F1F',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 15 / 255,
      shadowRadius: 8,
      boxShadow: '0px 3px 8px rgba(31, 31, 31, 0.059)',
      elevation: 3,
    },
    photoEditLtr: {
      right: 8,
    },
    photoEditRtl: {
      left: 8,
    },
    nameInput: {
      alignSelf: 'stretch',
      height: 48,
      borderRadius: 12,
      paddingHorizontal: 16,
      backgroundColor: c.surface,
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 1,
    },
    lostFoundRow: {
      alignSelf: 'stretch',
      minHeight: 52,
      borderRadius: 12,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: c.surface,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 1,
    },
    lostFoundLabel: {
      flex: 1,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      color: c.primaryText,
    },
    tallField: {
      alignSelf: 'stretch',
      minHeight: 78,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
      gap: 6,
      backgroundColor: c.surface,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 1,
    },
    fieldLabel: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
    },
    fieldValue: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      color: c.primaryText,
      padding: 0,
      margin: 0,
    },
    saveButton: {
      alignSelf: 'stretch',
      height: PRIMARY_BUTTON.height,
      borderRadius: PRIMARY_BUTTON.borderRadius,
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
      color: c.button.primaryText,
    },
    otpBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.4)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    otpCard: {
      width: '100%',
      borderRadius: 16,
      backgroundColor: c.surface,
      padding: 20,
      gap: 12,
    },
    otpTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 18,
      lineHeight: 24,
      color: c.primaryText,
    },
    otpBody: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
    },
    otpInput: {
      height: 48,
      borderRadius: 12,
      paddingHorizontal: 16,
      backgroundColor: c.background,
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      letterSpacing: 4,
    },
    otpCancel: {
      alignItems: 'center',
      paddingVertical: 8,
    },
    otpCancelLabel: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.secondaryText,
    },
  });
