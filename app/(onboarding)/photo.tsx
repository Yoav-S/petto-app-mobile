import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  useWindowDimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import BottomSheetModal from '@/components/ui/BottomSheetModal';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import OnboardingProgressDots from '@/components/onboarding/OnboardingProgressDots';
import OnboardingBackButton from '@/components/onboarding/OnboardingBackButton';
import OnboardingSkipButton from '@/components/onboarding/OnboardingSkipButton';
import {
  OnboardingPhotoEmpty,
  OnboardingPhotoMask,
  OnboardingDefaultPetPhoto,
} from '@/components/brand/onboarding';
import { pickImageFromCamera, pickImageFromLibrary } from '@/services/imagePicker';
import { usePetOnboardingDraft } from '@/store/petOnboardingDraft';
import { buildOnboardingProgress, saveOnboardingProgress } from '@/services/onboardingProgress';
import { getErrorMessage } from '@/services/errors';
import { goToPreviousOnboardingStep } from '@/utils/onboardingRoute';
import { t } from '@/i18n';
import { Spacing, type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { PET_PHOTO_STEP, PET_PHOTO_SHEET } from '@/constants/petOnboarding';
import { getPetOnboardingScale } from '@/utils/petOnboardingScale';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

export default function PetPhotoOnboardingScreen() {
  const { isRTL } = useLocale();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { contentWidth, heroWidth, heroHeight, heroScale } = getPetOnboardingScale(
    width,
    height,
    insets.top,
    insets.bottom,
  );

  const { draft, setPhotoUri } = usePetOnboardingDraft();
  const [photoUri, setLocalPhotoUri] = useState<string | null>(draft.photoUri);
  const [photoMime, setLocalPhotoMime] = useState<string | null>(draft.photoMime);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const seededPhoto = useRef(Boolean(draft.photoUri));

  useEffect(() => {
    if (seededPhoto.current || !draft.photoUri) return;
    seededPhoto.current = true;
    setLocalPhotoUri(draft.photoUri);
    setLocalPhotoMime(draft.photoMime);
  }, [draft.photoMime, draft.photoUri]);

  const heroW = heroWidth;
  const heroH = heroHeight;
  const sheetHeight = PET_PHOTO_SHEET.height;
  const hasPhoto = Boolean(photoUri);
  // Dog with no user pick → show bundled default in the polaroid frame.
  const showDefaultDog = !hasPhoto && draft.type === 'dog';
  /** Polaroid slot — mirrors to the reading start edge in Hebrew. */
  const photoW = Math.round(PET_PHOTO_STEP.userPhotoWidth * heroScale);
  const photoH = Math.round(PET_PHOTO_STEP.userPhotoHeight * heroScale);
  const photoTop = Math.round(PET_PHOTO_STEP.userPhotoTop * heroScale);
  const photoLeftLtr = Math.round(PET_PHOTO_STEP.userPhotoLeft * heroScale);
  const photoSlot = {
    width: photoW,
    height: photoH,
    top: photoTop,
    left: isRTL ? heroW - photoLeftLtr - photoW : photoLeftLtr,
  };
  const maskW = Math.round(PET_PHOTO_STEP.maskWidth * heroScale);
  const maskH = Math.round(PET_PHOTO_STEP.maskHeight * heroScale);
  const maskTop = Math.round(PET_PHOTO_STEP.maskTop * heroScale);
  const maskLeftLtr = Math.round(PET_PHOTO_STEP.maskLeft * heroScale);
  const maskSlot = {
    width: maskW,
    height: maskH,
    top: maskTop,
    left: isRTL ? heroW - maskLeftLtr - maskW : maskLeftLtr,
  };

  const closeSheet = () => setSheetVisible(false);

  const applyPickedImage = (uri: string, mime: string | null) => {
    setLocalPhotoUri(uri);
    setLocalPhotoMime(mime);
  };

  const pickImage = async (source: 'camera' | 'library') => {
    // Close sheet before presenting system picker — iOS double-opens otherwise.
    closeSheet();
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
    if (picked?.uri) applyPickedImage(picked.uri, picked.mimeType);
  };

  const handleRemovePhoto = () => {
    closeSheet();
    setLocalPhotoUri(null);
    setLocalPhotoMime(null);
  };

  const handleOpenSheet = () => {
    setSheetVisible(true);
  };

  const handleBack = async () => {
    if (saving) return;
    setSaving(true);
    try {
      // Keep local pick in memory; only https URLs go to the server draft.
      const serverPhoto = photoUri?.startsWith('https://') ? photoUri : null;
      setPhotoUri(photoUri, photoMime);
      await saveOnboardingProgress(
        buildOnboardingProgress('name', { ...draft, photoUri: serverPhoto, photoMime }),
      );
      goToPreviousOnboardingStep(router, 'photo');
    } catch (err: unknown) {
      Alert.alert(t('errors.load_failed'), getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const goNext = async (uri: string | null) => {
    if (saving) return;
    setSaving(true);
    try {
      // Defer Firebase upload until birth Finish — Continue stays snappy.
      // Local URI lives in the draft for this session; server only stores https.
      const serverPhoto = uri?.startsWith('https://') ? uri : null;
      setPhotoUri(uri, uri ? photoMime : null);
      setLocalPhotoUri(uri);
      await saveOnboardingProgress(
        buildOnboardingProgress(
          'birth',
          { ...draft, photoUri: uri, photoMime: uri ? photoMime : null },
          serverPhoto,
        ),
      );
      router.push('/(onboarding)/birth' as never);
    } catch (err: unknown) {
      Alert.alert(t('errors.load_failed'), getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleContinue = () => {
    void goNext(photoUri);
  };

  const handleSkip = () => {
    void goNext(null);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View
        style={[
          styles.header,
          headerRowDirection(isRTL),
          {
            marginTop: Math.max(8, PET_PHOTO_STEP.progressTop - insets.top),
            paddingHorizontal: PET_PHOTO_STEP.cardLeft,
          },
        ]}
      >
        <OnboardingBackButton onPress={() => { void handleBack(); }} />

        <View style={styles.headerCenter}>
          <OnboardingProgressDots currentStep={3} />
        </View>

        <OnboardingSkipButton onPress={saving ? () => {} : handleSkip} />
      </View>

      <View style={styles.flex}>
        <View
          style={[
            styles.card,
            {
              marginTop: (PET_PHOTO_STEP.cardTop - PET_PHOTO_STEP.progressTop - 40),
              marginHorizontal: PET_PHOTO_STEP.cardLeft,
              width: contentWidth,
              minHeight: PET_PHOTO_STEP.cardHeight,
              borderRadius: PET_PHOTO_STEP.cardRadius,
              paddingTop: PET_PHOTO_STEP.cardPaddingTop,
              paddingHorizontal: PET_PHOTO_STEP.cardPaddingH,
              paddingBottom: PET_PHOTO_STEP.cardPaddingBottom,
              gap: PET_PHOTO_STEP.cardGap,
            },
          ]}
        >
          <View
            style={[
              styles.inner,
              {
                width: '100%',
                gap: PET_PHOTO_STEP.innerGap,
              },
            ]}
          >
            {/* Order: svg → title → subtitle → add/change photo btn */}
            <Pressable
              onPress={handleOpenSheet}
              style={{
                width: heroW,
                height: heroH,
                alignSelf: 'center',
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 12,
              }}
              accessibilityRole="button"
              accessibilityLabel={t('petOnboarding.photo_add_a11y')}
            >
              <View
                style={[
                  StyleSheet.absoluteFill,
                  // Mirror the fridge/polaroid art so the frame sits on the start edge.
                  isRTL ? { transform: [{ scaleX: -1 }] } : null,
                ]}
                pointerEvents="none"
              >
                <OnboardingPhotoEmpty width={heroW} height={heroH} />
              </View>
              {hasPhoto ? (
                <Image
                  source={{ uri: photoUri! }}
                  style={{
                    position: 'absolute',
                    ...photoSlot,
                    zIndex: 2,
                  }}
                  contentFit="cover"
                />
              ) : showDefaultDog ? (
                <View
                  style={{
                    position: 'absolute',
                    ...photoSlot,
                    zIndex: 2,
                    elevation: 2,
                    overflow: 'hidden',
                  }}
                  pointerEvents="none"
                >
                  <OnboardingDefaultPetPhoto
                    width={photoSlot.width}
                    height={photoSlot.height}
                  />
                </View>
              ) : null}
              {(hasPhoto || showDefaultDog) ? (
                <View
                  style={{
                    position: 'absolute',
                    top: maskSlot.top,
                    left: maskSlot.left,
                    zIndex: 3,
                    elevation: 3,
                    ...(isRTL ? { transform: [{ scaleX: -1 }] } : null),
                  }}
                  pointerEvents="none"
                >
                  <OnboardingPhotoMask width={maskSlot.width} height={maskSlot.height} />
                </View>
              ) : null}
            </Pressable>

            <View
              style={[
                styles.copyBlock,
                { width: '100%', gap: PET_PHOTO_STEP.copyGap },
              ]}
            >
              <Text
                style={[
                  styles.title,
                  {
                    fontSize: PET_PHOTO_STEP.titleSize,
                    lineHeight: PET_PHOTO_STEP.titleLine,
                  },
                ]}
              >
                {t('petOnboarding.photo_title')}
              </Text>
              <Text
                style={[
                  styles.subtitle,
                  {
                    fontSize: PET_PHOTO_STEP.subtitleSize,
                    lineHeight: PET_PHOTO_STEP.subtitleLine,
                  },
                ]}
              >
                {t('petOnboarding.photo_subtitle')}
              </Text>
            </View>

            <Pressable
              onPress={handleOpenSheet}
              style={[
                styles.addPhotoBtn,
                headerRowDirection(isRTL),
                {
                  minWidth: PET_PHOTO_STEP.addBtnMinWidth,
                  minHeight: PET_PHOTO_STEP.addBtnHeight,
                  borderRadius: PET_PHOTO_STEP.addBtnRadius,
                  paddingHorizontal: PET_PHOTO_STEP.addBtnPaddingH,
                  paddingVertical: PET_PHOTO_STEP.addBtnPaddingV,
                  gap: PET_PHOTO_STEP.addBtnGap,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                hasPhoto ? t('profile.edit.change_photo') : t('petOnboarding.photo_add_a11y')
              }
            >
              <Ionicons
                name="image-outline"
                size={PET_PHOTO_STEP.addBtnIconSize}
                color={colors.primaryText}
              />
              <Text
                style={[
                  styles.addPhotoText,
                  {
                    fontSize: PET_PHOTO_STEP.addBtnFontSize,
                    lineHeight: PET_PHOTO_STEP.addBtnLineHeight,
                  },
                ]}
              >
                {hasPhoto ? t('profile.edit.change_photo') : t('pets.add_photo')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.footer,
          {
            paddingHorizontal: PET_PHOTO_STEP.continuePaddingH,
            paddingBottom: Math.max(insets.bottom, 10) + 8,
            paddingTop: 12,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
          },
        ]}
      >
        <Pressable
          onPress={handleContinue}
          disabled={saving}
          style={[
            styles.continueBtn,
            {
              width: contentWidth,
              height: PET_PHOTO_STEP.continueBtnHeight,
              borderRadius: PET_PHOTO_STEP.continueBtnRadius,
            },
          ]}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.button.primaryText} />
          ) : (
            <Text style={[styles.continueText, { fontSize: 16, lineHeight: 24 }]}>
              {t('onboarding.continue')}
            </Text>
          )}
        </Pressable>
      </View>

      <BottomSheetModal visible={sheetVisible} onClose={closeSheet}>
        <View
          style={[
            styles.sheet,
            {
              height: sheetHeight + insets.bottom + (hasPhoto ? 48 : 0),
              paddingBottom: insets.bottom,
              borderTopLeftRadius: PET_PHOTO_SHEET.radius,
              borderTopRightRadius: PET_PHOTO_SHEET.radius,
            },
          ]}
        >
          <View
            style={[
              styles.sheetTitleRow,
              headerRowDirection(isRTL),
              {
                height: PET_PHOTO_SHEET.titleRowHeight,
                marginTop: Spacing.md,
                paddingHorizontal: Spacing.lg,
              },
            ]}
          >
            <View style={styles.sheetTitleSpacer} />
            <Text
              style={[
                styles.sheetTitle,
                {
                  fontSize: PET_PHOTO_SHEET.optionFontSize,
                  lineHeight: PET_PHOTO_SHEET.optionLineHeight,
                },
              ]}
            >
              {t('petOnboarding.photo_sheet_title')}
            </Text>
            <Pressable
              onPress={closeSheet}
              hitSlop={12}
              style={[
                styles.sheetCloseBtn,
                {
                  width: PET_PHOTO_SHEET.closeSize,
                  height: PET_PHOTO_SHEET.closeSize,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('petOnboarding.photo_close_a11y')}
            >
              <Ionicons
                name="close"
                size={PET_PHOTO_SHEET.closeSize}
                color={colors.primaryText}
              />
            </Pressable>
          </View>

          <View style={styles.sheetBody}>
            <View
              style={[
                styles.sheetOptions,
                {
                  width: PET_PHOTO_SHEET.optionsWidth,
                  minHeight: PET_PHOTO_SHEET.optionsHeight,
                  borderRadius: PET_PHOTO_SHEET.optionsRadius,
                  padding: PET_PHOTO_SHEET.optionsPadding,
                  gap: PET_PHOTO_SHEET.optionsGap,
                },
              ]}
            >
              <Pressable onPress={() => pickImage('camera')} style={styles.sheetOptionRow}>
                <Text
                  style={[
                    styles.sheetOptionText,
                    {
                      fontSize: PET_PHOTO_SHEET.optionFontSize,
                      lineHeight: PET_PHOTO_SHEET.optionLineHeight,
                    },
                  ]}
                >
                  {t('petOnboarding.photo_take')}
                </Text>
              </Pressable>
              <View
                style={[
                  styles.sheetDivider,
                  { marginHorizontal: PET_PHOTO_SHEET.optionsPadding },
                ]}
              />
              <Pressable onPress={() => pickImage('library')} style={styles.sheetOptionRow}>
                <Text
                  style={[
                    styles.sheetOptionText,
                    {
                      fontSize: PET_PHOTO_SHEET.optionFontSize,
                      lineHeight: PET_PHOTO_SHEET.optionLineHeight,
                    },
                  ]}
                >
                  {t('petOnboarding.photo_choose_library')}
                </Text>
              </Pressable>
              {hasPhoto ? (
                <>
                  <View
                    style={[
                      styles.sheetDivider,
                      { marginHorizontal: PET_PHOTO_SHEET.optionsPadding },
                    ]}
                  />
                  <Pressable onPress={handleRemovePhoto} style={styles.sheetOptionRow}>
                    <Text
                      style={[
                        styles.sheetOptionTextDanger,
                        {
                          fontSize: PET_PHOTO_SHEET.optionFontSize,
                          lineHeight: PET_PHOTO_SHEET.optionLineHeight,
                        },
                      ]}
                    >
                      {t('petOnboarding.photo_remove')}
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          </View>

          <View
            style={[
              styles.sheetCancelSection,
              {
                height: PET_PHOTO_SHEET.cancelSectionHeight,
                gap: PET_PHOTO_SHEET.cancelGap,
              },
            ]}
          >
            <Pressable onPress={closeSheet} style={styles.sheetCancelBtn}>
              <Text
                style={[
                  styles.sheetCancelText,
                  {
                    fontSize: PET_PHOTO_SHEET.cancelFontSize,
                    lineHeight: PET_PHOTO_SHEET.cancelLineHeight,
                  },
                ]}
              >
                {t('petOnboarding.photo_cancel')}
              </Text>
            </Pressable>
          </View>
        </View>
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: c.background,
    },
    flex: {
      flex: 1,
    },
    header: {
      alignItems: 'center',
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
    },
    card: {
      alignSelf: 'center',
      backgroundColor: c.surface,
      alignItems: 'center',
    },
    inner: {
      alignSelf: 'center',
      alignItems: 'center',
    },
    copyBlock: {
      alignSelf: 'center',
      alignItems: 'stretch',
    },
    title: {
      fontFamily: 'Rubik-Regular',
      color: c.primaryText,
      ...textAlignStart(),
      alignSelf: 'stretch',
    },
    subtitle: {
      fontFamily: 'Rubik-Regular',
      color: c.secondaryText,
      ...textAlignStart(),
      alignSelf: 'stretch',
    },
    addPhotoBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      borderWidth: 1,
      borderColor: c.border,
      // panel (#F6F7F9 / #111315) breaks slightly from card surface
      backgroundColor: c.panel,
    },
    addPhotoText: {
      fontFamily: 'Rubik-Medium',
      color: c.primaryText,
      textAlign: 'center',
    },
    footer: {
      alignItems: 'center',
      width: '100%',
      backgroundColor: c.panel,
      shadowColor: '#1E1E1E',
      shadowOffset: { width: 0, height: -1 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      boxShadow: '0px -1px 8px rgba(30, 30, 30, 0.060)',
      elevation: 6,
    },
    continueBtn: {
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 10,
    },
    continueText: {
      fontFamily: 'Rubik-Medium',
      color: c.button.primaryText,
      textAlign: 'center',
    },
    sheet: {
      width: '100%',
      backgroundColor: c.panel,
      alignItems: 'center',
    },
    sheetTitleRow: {
      alignItems: 'center',
      justifyContent: 'space-between',
      alignSelf: 'stretch',
    },
    sheetTitleSpacer: {
      width: 24,
    },
    sheetTitle: {
      flex: 1,
      fontFamily: 'Rubik-Regular',
      color: c.primaryText,
      textAlign: 'center',
    },
    sheetCloseBtn: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetBody: {
      flex: 1,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetOptions: {
      backgroundColor: c.surface,
      alignSelf: 'center',
    },
    sheetOptionRow: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 4,
    },
    sheetOptionText: {
      fontFamily: 'Rubik-Regular',
      color: c.primaryText,
      textAlign: 'center',
    },
    sheetOptionTextDanger: {
      fontFamily: 'Rubik-Regular',
      color: c.error,
      textAlign: 'center',
    },
    sheetDivider: {
      height: 1,
      backgroundColor: c.border,
    },
    sheetCancelSection: {
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetCancelBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
    },
    sheetCancelText: {
      fontFamily: 'Rubik-Medium',
      color: c.primaryText,
      textAlign: 'center',
    },
  });
