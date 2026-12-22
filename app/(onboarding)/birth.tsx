import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  useWindowDimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import OnboardingProgressDots from '@/components/onboarding/OnboardingProgressDots';
import OnboardingBackButton from '@/components/onboarding/OnboardingBackButton';
import OnboardingSkipButton from '@/components/onboarding/OnboardingSkipButton';
import BirthDatePickerSheet from '@/components/onboarding/BirthDatePickerSheet';
import { OnboardingCalendar } from '@/components/brand/onboarding';
import { usePetOnboardingDraft } from '@/store/petOnboardingDraft';
import { useActivePet } from '@/store/petStore';
import { createPet } from '@/services/pets';
import { playPetSound } from '@/services/petSound';
import { uploadPetPhoto } from '@/services/storage';
import { setOnboardingComplete } from '@/services/onboarding';
import { buildOnboardingProgress, saveOnboardingProgress } from '@/services/onboardingProgress';
import { goToPreviousOnboardingStep } from '@/utils/onboardingRoute';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/errors';
import { presentPremiumLimitFromError } from '@/services/subscription';
import { t } from '@/i18n';
import { Radius, Spacing, type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { PET_BIRTH_STEP, PET_ONBOARDING_HERO } from '@/constants/petOnboarding';
import { getPetOnboardingScale } from '@/utils/petOnboardingScale';
import { formatDisplayDateLong, parseIsoDate } from '@/utils/calendar';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

function formatDisplayDate(iso: string): string {
  return formatDisplayDateLong(iso) || iso;
}

export default function PetBirthOnboardingScreen() {
  const { isRTL } = useLocale();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { contentWidth, heroWidth, heroHeight } = getPetOnboardingScale(
    width,
    height,
    insets.top,
    insets.bottom,
  );

  const { draft, setBirthDate } = usePetOnboardingDraft();
  const { setActivePetId } = useActivePet();
  const { markHasPets } = useAuth();

  const [birthDate, setLocalBirthDate] = useState<string | null>(draft.birthDate);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const seededBirth = useRef(Boolean(draft.birthDate));

  useEffect(() => {
    if (seededBirth.current || !draft.birthDate) return;
    seededBirth.current = true;
    setLocalBirthDate(draft.birthDate);
  }, [draft.birthDate]);

  const handleBack = async () => {
    if (isSubmitting) return;
    setBirthDate(birthDate);
    try {
      await saveOnboardingProgress(
        buildOnboardingProgress('photo', { ...draft, birthDate }),
      );
      goToPreviousOnboardingStep(router, 'birth');
    } catch (err: unknown) {
      Alert.alert(t('errors.load_failed'), getErrorMessage(err));
    }
  };

  const handleOpenSheet = () => {
    setSheetVisible(true);
  };

  const handleConfirmDate = (isoDate: string) => {
    setLocalBirthDate(isoDate);
    setBirthDate(isoDate);
    setSheetVisible(false);
    void saveOnboardingProgress(
      buildOnboardingProgress('birth', { ...draft, birthDate: isoDate }),
    ).catch(() => {});
  };

  const completeOnboarding = async (date: string | null) => {
    if (!draft.name || !draft.type) {
      Alert.alert(t('petOnboarding.birth_missing_data'));
      return;
    }

    setIsSubmitting(true);
    setBirthDate(date);

    try {
      let photoUrl: string | null = null;
      if (draft.photoUri?.startsWith('https://')) {
        photoUrl = draft.photoUri;
      } else if (draft.photoUri) {
        // Single upload at finish (photo Continue only keeps the local URI).
        photoUrl = await uploadPetPhoto(draft.photoUri, draft.photoMime);
        if (!photoUrl.startsWith('https://')) {
          throw new Error('IMAGE_UPLOAD_FAILED');
        }
      }

      const pet = await createPet({
        name: draft.name,
        type: draft.type,
        birth_date: date,
        photo_url: photoUrl,
      });
      await setOnboardingComplete();
      markHasPets();
      playPetSound(draft.type);
      setActivePetId(pet.id);
      router.replace('/(tabs)' as never);
    } catch (err: unknown) {
      if (!presentPremiumLimitFromError(err)) {
        Alert.alert(t('errors.load_failed'), getErrorMessage(err));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinish = () => {
    void completeOnboarding(birthDate);
  };

  const handleSkip = () => {
    if (isSubmitting) return;
    void completeOnboarding(null);
  };

  const selectLabel = birthDate
    ? formatDisplayDate(birthDate)
    : t('petOnboarding.birth_select');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View
        style={[
          styles.header,
          headerRowDirection(isRTL),
          {
            marginTop: Math.max(8, PET_BIRTH_STEP.progressTop - insets.top),
            paddingHorizontal: PET_BIRTH_STEP.cardLeft,
          },
        ]}
      >
        <OnboardingBackButton onPress={() => { void handleBack(); }} />

        <View style={styles.headerCenter}>
          <OnboardingProgressDots currentStep={4} />
        </View>

        <OnboardingSkipButton onPress={handleSkip} />
      </View>

      <View style={styles.flex}>
        <View
          style={[
            styles.card,
            {
              marginTop: PET_BIRTH_STEP.cardTop - PET_BIRTH_STEP.progressTop - 40,
              marginHorizontal: PET_BIRTH_STEP.cardLeft,
              width: contentWidth,
              minHeight: PET_BIRTH_STEP.cardHeight,
              borderRadius: PET_BIRTH_STEP.cardRadius,
              paddingHorizontal: PET_BIRTH_STEP.cardPaddingH,
              paddingTop: PET_BIRTH_STEP.cardPaddingTop,
              paddingBottom: PET_BIRTH_STEP.cardPaddingBottom,
              gap: PET_BIRTH_STEP.cardGap,
            },
          ]}
        >
          <View style={styles.heroFrame}>
            <OnboardingCalendar width={heroWidth} height={heroHeight} />
          </View>

          <View
            style={[
              styles.copyBlock,
              {
                width: '100%',
                gap: PET_BIRTH_STEP.copyGap,
              },
            ]}
          >
            <View style={{ gap: PET_BIRTH_STEP.titleBlockGap }}>
              <Text
                style={[
                  styles.title,
                  {
                    fontSize: PET_BIRTH_STEP.titleSize,
                    lineHeight: PET_BIRTH_STEP.titleLine,
                  },
                ]}
              >
                {t('petOnboarding.birth_title')}
              </Text>
              <Text
                style={[
                  styles.subtitle,
                  {
                    fontSize: PET_BIRTH_STEP.subtitleSize,
                    lineHeight: PET_BIRTH_STEP.subtitleLine,
                  },
                ]}
              >
                {t('petOnboarding.birth_subtitle')}
              </Text>
            </View>

            <Pressable
              onPress={handleOpenSheet}
              style={[
                styles.selectBtn,
                {
                  width: '100%',
                  height: PET_BIRTH_STEP.selectBtnHeight,
                  borderRadius: PET_BIRTH_STEP.selectBtnRadius,
                  paddingHorizontal: Spacing.lg,
                  paddingVertical: Spacing.md,
                  alignItems: isRTL ? 'flex-end' : 'flex-start',
                },
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.selectBtnText,
                  {
                    fontSize: 16,
                    lineHeight: 24,
                    color: birthDate ? colors.primaryText : colors.secondaryText,
                  },
                ]}
              >
                {selectLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.footer,
          {
            paddingHorizontal: PET_BIRTH_STEP.continuePaddingH,
            paddingBottom: Math.max(insets.bottom, 10) + Spacing.sm,
            paddingTop: Spacing.md,
            borderTopLeftRadius: Radius.xl,
            borderTopRightRadius: Radius.xl,
          },
        ]}
      >
        <Pressable
          onPress={handleFinish}
          disabled={isSubmitting}
          style={[
            styles.continueBtn,
            {
              width: contentWidth,
              height: PET_BIRTH_STEP.continueBtnHeight,
              borderRadius: PET_BIRTH_STEP.continueBtnRadius,
              opacity: isSubmitting ? 0.6 : 1,
            },
          ]}
          accessibilityRole="button"
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={styles.continueText}>{t('petOnboarding.finish')}</Text>
          )}
        </Pressable>
      </View>

      <BirthDatePickerSheet
        visible={sheetVisible}
        initialDate={parseIsoDate(birthDate)}
        confirmLabel={t('common.save')}
        onClose={() => setSheetVisible(false)}
        onConfirm={handleConfirmDate}
      />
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
  heroFrame: {
    alignSelf: 'center',
    borderRadius: PET_ONBOARDING_HERO.radius,
    overflow: 'hidden',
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
  selectBtn: {
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    justifyContent: 'center',
    direction: 'ltr',
  },
  selectBtnText: {
    fontFamily: 'Rubik-Regular',
    ...textAlignStart(),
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
    fontSize: 16,
    lineHeight: 24,
    color: c.button.primaryText,
    textAlign: 'center',
  },
});
