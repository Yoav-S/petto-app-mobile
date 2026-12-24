import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Alert,
  Pressable,
  Keyboard,
} from 'react-native';
import { Image } from 'expo-image';
import AppTextInput from '@/components/ui/AppTextInput';
import HeaderScrollLayout from '@/components/ui/HeaderScrollLayout';
import CreateScreenShell from '@/components/ui/CreateScreenShell';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import HeaderTitle from '@/components/ui/HeaderTitle';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickImageFromCamera, pickImageFromLibrary } from '@/services/imagePicker';
import { type ThemeColors } from '@/constants/theme';
import { centeredInputText } from '@/constants/textField';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { ProfilePillField, ProfileSelectField } from '@/components/profile/ProfileFormFields';
import BirthDatePickerSheet from '@/components/onboarding/BirthDatePickerSheet';
import EditPhotoSheet from '@/components/health/EditPhotoSheet';
import { OnboardingPhotoAdd } from '@/components/brand/onboarding';
import { HealthFormScreen } from '@/components/health/HealthKeyboardFooter';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import { t } from '@/i18n';
import { createPet } from '@/services/pets';
import { playPetSound, warmupPetSounds } from '@/services/petSound';
import { uploadPetPhoto } from '@/services/storage';
import { getErrorMessage } from '@/services/errors';
import { guardAddPet, presentPremiumLimitFromError } from '@/services/subscription';
import { usePetsQuery } from '@/hooks/useCachedQueries';
import { useActivePet } from '@/store/petStore';
import { formatDisplayDate, parseIsoDate } from '@/utils/calendar';
import type { PetType } from '@/store/petOnboardingDraft';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { DiscardChangesModal } from '@/components/ui/ConfirmModal';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, stretchTextStart } from '@/utils/rtl';

const HEADER_GAP = 10;
const HEADER_ROW = 32;
const HEADER_BOTTOM = 22;

function AddPetHeader() {
  const router = useRouter();
  const { isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);

  return (
    <View style={[styles.header, { paddingTop: insets.top + HEADER_GAP }]}>
      <View style={[styles.headerRow, headerRowDirection(isRTL)]}>
        <HeaderIconButton
          onPress={() => router.back()}
          accessibilityLabel={t('common.close')}
        >
          <Ionicons name="close" size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
        </HeaderIconButton>
        <View style={styles.headerTitleSlot}>
          <HeaderTitle hasTrailing={false}>{t('pets.add_title')}</HeaderTitle>
        </View>
      </View>
    </View>
  );
}

const TYPE_DOG_EMOJI = require('@/assets/images/pets/type-dog.png');
const TYPE_CAT_EMOJI = require('@/assets/images/pets/type-cat.png');

const CARD_SHADOW = {
  shadowColor: '#2D2D2A',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.04,
  shadowRadius: 20,
  boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
  elevation: 3,
};

const TYPE_CARD = {
  height: 90,
  radius: 12,
  padV: 14,
  padH: 16,
  gap: 10,
  optionsGap: 16,
  chipW: 92,
  optionH: 36,
  optionRadius: 12,
  optionPadV: 6,
  optionPadH: 16,
  optionGap: 10,
  emoji: 20,
} as const;

export default function AddPetScreen() {
  const { isRTL } = useLocale();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const toast = useToast();
  const router = useRouter();
  const { setActivePetId } = useActivePet();
  const petsQuery = usePetsQuery();
  const pets = petsQuery.data ?? [];
  const { contentWidth } = useResponsiveLayout();
  const { scrollRef, onScroll, onInputFocus } = useKeyboardAwareScroll(0);

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [petType, setPetType] = useState<PetType | null>(null);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [sex, setSex] = useState<string | null>(null);
  const [birthSheetVisible, setBirthSheetVisible] = useState(false);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const nameInputRef = useRef<TextInput>(null);

  useEffect(() => {
    warmupPetSounds();
  }, []);

  const layout = useMemo(
    () => ({
      formTop: 0,
      formGap: 22,
      cardWidth: contentWidth,
      photoSize: 128,
      photoInner: 116,
      photoInset: 6,
      photoRadius: 22,
      inputHeight: 52,
    }),
    [contentWidth],
  );

  const canSave = name.trim().length > 0 && !!petType && !submitting;
  const isDirty =
    Boolean(photoUri) ||
    name.length > 0 ||
    petType != null ||
    birthDate != null ||
    sex != null;
  const { discardVisible, onDiscard, onStay, skipPrompt } = useUnsavedChangesGuard(
    isDirty,
    submitting,
  );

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
    if (picked?.uri) {
      setPhotoUri(picked.uri);
      setPhotoMime(picked.mimeType);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoSheetVisible(false);
    setPhotoUri(null);
    setPhotoMime(null);
  };

  const handleSave = async () => {
    Keyboard.dismiss();
    if (!canSave || !petType) return;
    if (!(await guardAddPet(router, pets.length))) return;
    try {
      setSubmitting(true);
      let photoUrl: string | null = null;
      if (photoUri) {
        photoUrl = await uploadPetPhoto(photoUri, photoMime);
        if (!photoUrl.startsWith('https://')) {
          throw new Error('IMAGE_UPLOAD_FAILED');
        }
      }
      const pet = await createPet({
        name: name.trim(),
        type: petType,
        birth_date: birthDate,
        photo_url: photoUrl,
        sex,
      });
      playPetSound(petType);
      await setActivePetId(pet.id);
      skipPrompt(() => router.back());
    } catch (err) {
      if (!presentPremiumLimitFromError(err)) {
        toast.showError(getErrorMessage(err));
      }
      setSubmitting(false);
    }
  };

  return (
    <>
      <CreateScreenShell>
      <HeaderScrollLayout
        header={<AddPetHeader />}
        edges={['left', 'right']}
        bottomFade
        fadeMode="form"
        contentGap={16}
        chromePaddingBottom={0}
      >
        {({ paddingTop }) => (
          <HealthFormScreen
          scrollInsetTop={paddingTop}
          scrollRef={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingTop: layout.formTop,
            gap: layout.formGap,
            alignItems: 'center',
          }}
          footer={{
            label: t('common.save'),
            disabled: !canSave,
            loading: submitting,
            onPress: () => void handleSave(),
          }}
        >
          <Pressable
            onPress={() => {
              setBirthSheetVisible(false);
              setPhotoSheetVisible(true);
            }}
            style={{
              width: layout.photoSize,
              height: layout.photoSize,
              alignSelf: 'center',
            }}
            accessibilityRole="button"
            accessibilityLabel={t('pets.add_photo')}
          >
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={{
                  width: layout.photoInner,
                  height: layout.photoInner,
                  borderRadius: layout.photoRadius,
                  marginTop: layout.photoInset,
                  marginLeft: isRTL ? 0 : layout.photoInset,
                  marginRight: isRTL ? layout.photoInset : 0,
                }}
                contentFit="cover"
              />
            ) : (
              <OnboardingPhotoAdd width={layout.photoSize} height={layout.photoSize} />
            )}
          </Pressable>

          <AppTextInput
            ref={nameInputRef}
            style={[
              styles.nameInput,
              CARD_SHADOW,
              {
                width: layout.cardWidth,
                height: layout.inputHeight,
                borderRadius: 12,
              },
            ]}
            value={name}
            onChangeText={setName}
            placeholder={t('pets.name_placeholder')}
            placeholderTextColor={colors.secondaryText}
            autoCapitalize="words"
            submitBehavior="blurAndSubmit"
            textAlignVertical="center"
            onFocus={onInputFocus}
          />

          <View
            style={[
              styles.typeCard,
              CARD_SHADOW,
              {
                width: layout.cardWidth,
                minHeight: TYPE_CARD.height,
                borderRadius: TYPE_CARD.radius,
                paddingVertical: TYPE_CARD.padV,
                paddingHorizontal: TYPE_CARD.padH,
                gap: TYPE_CARD.gap,
              },
            ]}
          >
            <Text style={[styles.typeLabel, stretchTextStart()]}>{t('pets.type')}</Text>
            <View style={[styles.typeOptions, headerRowDirection(isRTL), { gap: TYPE_CARD.optionsGap }]}>
              {(['dog', 'cat'] as const).map((type) => {
                const selected = petType === type;
                const label = type === 'dog' ? t('petOnboarding.dog') : t('petOnboarding.cat');
                const emoji = type === 'dog' ? TYPE_DOG_EMOJI : TYPE_CAT_EMOJI;
                return (
                  <Pressable
                    key={type}
                    onPress={() => {
                      setPetType(type);
                      playPetSound(type);
                    }}
                    style={[
                      styles.typeOption,
                      headerRowDirection(isRTL),
                      {
                        minWidth: TYPE_CARD.chipW,
                        minHeight: TYPE_CARD.optionH,
                        borderRadius: TYPE_CARD.optionRadius,
                        paddingTop: TYPE_CARD.optionPadV,
                        paddingBottom: TYPE_CARD.optionPadV,
                        paddingHorizontal: TYPE_CARD.optionPadH,
                        gap: TYPE_CARD.optionGap,
                      },
                      selected ? styles.typeOptionSelected : styles.typeOptionUnselected,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={label}
                  >
                    <Image
                      source={emoji}
                      style={{ width: TYPE_CARD.emoji, height: TYPE_CARD.emoji }}
                      contentFit="contain"
                    />
                    <Text
                      style={[
                        styles.typeOptionText,
                        selected ? styles.typeOptionTextSelected : styles.typeOptionTextUnselected,
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ width: layout.cardWidth }}>
            <ProfileSelectField
              label={t('profile.birth_date')}
              valueText={birthDate ? formatDisplayDate(birthDate) : null}
              showIcon={false}
              onPress={() => {
                setPhotoSheetVisible(false);
                setBirthSheetVisible(true);
              }}
            />
          </View>

          <View style={{ width: layout.cardWidth }}>
            <ProfilePillField
              layout="sex"
              label={t('profile.sex')}
              value={sex}
              onChange={setSex}
              options={[
                { value: 'male', label: t('profile.sex_male') },
                { value: 'female', label: t('profile.sex_female') },
              ]}
            />
          </View>
          </HealthFormScreen>
        )}
      </HeaderScrollLayout>
      </CreateScreenShell>

      <BirthDatePickerSheet
        visible={birthSheetVisible}
        initialDate={parseIsoDate(birthDate)}
        onClose={() => setBirthSheetVisible(false)}
        onConfirm={(iso) => {
          setBirthDate(iso);
          setBirthSheetVisible(false);
        }}
      />

      <EditPhotoSheet
        visible={photoSheetVisible}
        onClose={() => setPhotoSheetVisible(false)}
        onTake={() => void pickImage('camera')}
        onChoose={() => void pickImage('library')}
        onRemove={photoUri ? handleRemovePhoto : undefined}
      />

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
    header: {
      paddingBottom: HEADER_BOTTOM,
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
    headerRow: {
      minHeight: HEADER_ROW,
      alignItems: 'center',
      gap: 16,
    },
    headerTitleSlot: {
      flex: 1,
      minWidth: 0,
    },
    safeArea: {
      flex: 1,
      backgroundColor: c.background,
    },
    flex: {
      flex: 1,
    },
    nameInput: {
      ...centeredInputText({
        fontFamily: 'Rubik-Regular',
        fontSize: 16,
        lineHeight: 20,
        color: c.primaryText,
        backgroundColor: c.surface,
        paddingHorizontal: 16,
        height: undefined,
      }),
    },
    typeCard: {
      backgroundColor: c.surface,
      justifyContent: 'center',
    },
    typeLabel: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
    },
    typeOptions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    typeOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    typeOptionSelected: {
      backgroundColor: c.brand,
    },
    typeOptionUnselected: {
      backgroundColor: c.inactiveControl,
    },
    typeOptionText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
    },
    typeOptionTextSelected: {
      color: c.button.primaryText,
    },
    typeOptionTextUnselected: {
      color: c.primaryText,
    },
  });
