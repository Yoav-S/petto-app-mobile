import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import OnboardingProgressDots from '@/components/onboarding/OnboardingProgressDots';
import OnboardingBackButton from '@/components/onboarding/OnboardingBackButton';
import { OnboardingCollar } from '@/components/brand/onboarding';
import { HealthKeyboardAvoidingView } from '@/components/health/HealthKeyboardFooter';
import AppTextInput from '@/components/ui/AppTextInput';
import { dismissKeyboard, useKeyboardCoveredInset } from '@/components/ui/keyboardUtils';
import DismissKeyboardView from '@/components/ui/DismissKeyboardView';
import { usePetOnboardingDraft } from '@/store/petOnboardingDraft';
import { buildOnboardingProgress, saveOnboardingProgress } from '@/services/onboardingProgress';
import { goToPreviousOnboardingStep } from '@/utils/onboardingRoute';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { type ThemeColors } from '@/constants/theme';
import { centeredInputText } from '@/constants/textField';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { PET_NAME_STEP, PET_ONBOARDING_HERO } from '@/constants/petOnboarding';
import { getPetOnboardingScale } from '@/utils/petOnboardingScale';

const PET_NAME_REGEX = /^[\p{L}]+$/u;

function isValidPetName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 1 && PET_NAME_REGEX.test(trimmed);
}

export default function PetNameOnboardingScreen() {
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
  const inputRef = useRef<TextInput>(null);

  const { draft, setName } = usePetOnboardingDraft();
  const [name, setLocalName] = useState(draft.name);
  const [saving, setSaving] = useState(false);
  const seededName = useRef(draft.name.length > 0);

  const canContinue = isValidPetName(name);

  useEffect(() => {
    if (seededName.current || !draft.name) return;
    seededName.current = true;
    setLocalName(draft.name);
  }, [draft.name]);

  const handleNameChange = (text: string) => {
    const lettersOnly = text.replace(/[^\p{L}]/gu, '');
    setLocalName(lettersOnly);
  };

  const handleContinue = async () => {
    if (!canContinue || saving) return;
    dismissKeyboard();
    const trimmed = name.trim();
    setSaving(true);
    setName(trimmed);
    try {
      await saveOnboardingProgress(
        buildOnboardingProgress('photo', { ...draft, name: trimmed }),
      );
      router.push('/(onboarding)/photo' as never);
    } catch (err: unknown) {
      Alert.alert(t('errors.load_failed'), getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleBack = async () => {
    if (saving) return;
    const trimmed = name.trim();
    setSaving(true);
    if (trimmed) setName(trimmed);
    try {
      await saveOnboardingProgress(
        buildOnboardingProgress('type', { ...draft, name: trimmed }),
      );
      goToPreviousOnboardingStep(router, 'name');
    } catch (err: unknown) {
      Alert.alert(t('errors.load_failed'), getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cardRadius = PET_NAME_STEP.cardRadius;
  const coveredInset = useKeyboardCoveredInset();
  /** Android resize keeps Continue on the real bottom; iOS needs an explicit lift. */
  const bottomLift = Platform.OS === 'ios' ? coveredInset : 0;
  const footerPadBottom = Math.max(insets.bottom, 10) + 8;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Sticky Continue — always visible at the screen bottom. */}
      <HealthKeyboardAvoidingView>
        <DismissKeyboardView style={bottomLift > 0 ? { paddingBottom: bottomLift } : undefined}>
        <View
          style={[
            styles.header,
            {
              marginTop: Math.max(8, PET_NAME_STEP.progressTop - insets.top),
              paddingHorizontal: PET_NAME_STEP.cardLeft,
            },
          ]}
        >
          <OnboardingBackButton onPress={() => { void handleBack(); }} />
          <View style={styles.headerCenter}>
            <OnboardingProgressDots currentStep={2} />
          </View>
          <View style={styles.headerSide} />
        </View>

        <View style={styles.flex}>
          <View
            style={[
              styles.card,
              {
                marginTop: PET_NAME_STEP.cardTop - PET_NAME_STEP.progressTop - 40,
                marginHorizontal: PET_NAME_STEP.cardLeft,
                width: contentWidth,
                minHeight: PET_NAME_STEP.cardHeight,
                borderRadius: cardRadius,
                paddingHorizontal: PET_NAME_STEP.cardPaddingH,
                paddingTop: PET_NAME_STEP.cardPaddingTop,
                paddingBottom: PET_NAME_STEP.cardPaddingBottom,
                gap: PET_NAME_STEP.cardGap,
              },
            ]}
          >
            <View style={styles.heroFrame}>
              <OnboardingCollar width={heroWidth} height={heroHeight} />
            </View>

            <View
              style={[
                styles.copyBlock,
                {
                  width: '100%',
                  gap: PET_NAME_STEP.copyGap,
                },
              ]}
            >
              <Text
                style={[
                  styles.title,
                  {
                    fontSize: PET_NAME_STEP.titleSize,
                    lineHeight: PET_NAME_STEP.titleLine,
                  },
                ]}
              >
                {t('petOnboarding.name_title')}
              </Text>
              <Text
                style={[
                  styles.subtitle,
                  {
                    fontSize: PET_NAME_STEP.subtitleSize,
                    lineHeight: PET_NAME_STEP.subtitleLine,
                  },
                ]}
              >
                {t('petOnboarding.name_subtitle')}
              </Text>

              <AppTextInput
                ref={inputRef}
                style={[
                  styles.input,
                  {
                    width: '100%',
                    height: PET_NAME_STEP.inputHeight,
                    borderRadius: PET_NAME_STEP.inputRadius,
                  },
                ]}
                value={name}
                onChangeText={handleNameChange}
                placeholder={t('petOnboarding.name_placeholder')}
                placeholderTextColor={colors.secondaryText}
                autoCapitalize="words"
                autoCorrect={false}
                keyboardType="default"
                textContentType="name"
                textAlign="left"
                textAlignVertical="center"
              />
            </View>
          </View>
        </View>

        <View
          style={[
            styles.footer,
            {
              paddingHorizontal: 20,
              paddingBottom: footerPadBottom,
              paddingTop: 12,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
            },
          ]}
        >
          <Pressable
            onPress={handleContinue}
            disabled={!canContinue || saving}
            style={[
              styles.continueBtn,
              {
                width: contentWidth,
                height: 48,
                borderRadius: 12,
              },
              !canContinue && styles.continueBtnDisabled,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canContinue || saving }}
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
        </DismissKeyboardView>
      </HealthKeyboardAvoidingView>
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
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 32,
    },
    headerSide: {
      width: 32,
      height: 32,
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
      width: '100%',
    },
    title: {
      fontFamily: 'Rubik-Regular',
      color: c.primaryText,
      textAlign: 'left',
      alignSelf: 'stretch',
    },
    subtitle: {
      fontFamily: 'Rubik-Regular',
      color: c.secondaryText,
      textAlign: 'left',
      alignSelf: 'stretch',
    },
    input: {
      ...centeredInputText({
        fontFamily: 'Rubik-Regular',
        fontSize: 16,
        lineHeight: 20,
        color: c.primaryText,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        paddingHorizontal: 16,
        height: undefined,
        textAlign: 'left',
      }),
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
    continueBtnDisabled: {
      backgroundColor: c.button.disabledBg,
    },
    continueText: {
      fontFamily: 'Rubik-Medium',
      color: c.button.primaryText,
      textAlign: 'center',
    },
  });
