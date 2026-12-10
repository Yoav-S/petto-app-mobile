import React from 'react';
import { Text, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { useLocale, useT } from '@/context/LocaleContext';

type Props = {
  width: number;
  height: number;
};

const COLLAR = require('@/assets/images/onboarding/collar.png') as ImageSource;
const BED = require('@/assets/images/onboarding/bed.png') as ImageSource;
const CALENDAR = require('@/assets/images/onboarding/calendar.png') as ImageSource;
const ADD_PHOTO_EMPTY = require('@/assets/images/onboarding/add-photo-empty.png') as ImageSource;
const MASK_HOLDER = require('@/assets/images/onboarding/mask-group-image-holder.png') as ImageSource;
const DOG_DAY = require('@/assets/images/onboarding/dog-day.png') as ImageSource;
const DOG_DARK = require('@/assets/images/onboarding/dog-dark.png') as ImageSource;
const CAT_DAY = require('@/assets/images/onboarding/cat-day.png') as ImageSource;
const CAT_DARK = require('@/assets/images/onboarding/cat-dark.png') as ImageSource;
const NO_PET_DEFAULT = require('@/assets/images/onboarding/no-pet-images-default.jpg') as ImageSource;

function Art({ source, width, height }: Props & { source: ImageSource }) {
  return (
    <Image
      source={source}
      style={{ width, height }}
      contentFit="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

/** Name onboarding collar illustration. */
export function OnboardingCollar(props: Props) {
  return <Art source={COLLAR} {...props} />;
}

/** Pet-type onboarding bed illustration. */
export function OnboardingBed(props: Props) {
  return <Art source={BED} {...props} />;
}

/** Birth-date onboarding hero. */
export function OnboardingCalendar(props: Props) {
  return <Art source={CALENDAR} {...props} />;
}

/** Photo step empty illustration (no user photo yet). */
export function OnboardingPhotoEmpty(props: Props) {
  return <Art source={ADD_PHOTO_EMPTY} {...props} />;
}

/** Circular crop that sits over the user photo (holding fingers). */
export function OnboardingPhotoMask(props: Props) {
  return <Art source={MASK_HOLDER} {...props} />;
}

/** Bundled default dog portrait (no-pet-images-default). */
export const ONBOARDING_DEFAULT_DOG_PHOTO = NO_PET_DEFAULT;

/** Default dog photo shown in the hero frame when no user photo yet. */
export function OnboardingDefaultPetPhoto(props: Props) {
  return (
    <Image
      source={NO_PET_DEFAULT}
      style={{ width: props.width, height: props.height }}
      contentFit="cover"
      accessibilityIgnoresInvertColors
    />
  );
}

/** Design frame 157 — label sits under the camera glyph. */
const FRAME = 157;
/** Figma label: Rubik Regular 14 / 20 — fixed on every platform, never scaled. */
const LABEL_FONT = 14;
const LABEL_LINE = 20;
const LABEL_PAD_X = 10;

/**
 * Square photo-picker placeholder — in-app add pet / account.
 * Camera chrome scales with the tile; label typography stays 14/20 everywhere.
 */
export function OnboardingPhotoAdd({ width, height }: Props) {
  const { locale, isRTL } = useLocale();
  const t = useT();
  const label = t('pets.add_photo');
  const scale = width / FRAME;
  const padX = LABEL_PAD_X * scale;

  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox={`0 0 ${FRAME} ${FRAME}`}>
        <Rect
          x={0.5}
          y={0.5}
          width={156}
          height={156}
          rx={22}
          fill="white"
          stroke="#1F2937"
          strokeLinecap="round"
        />
        <Rect x={7.5} y={7.5} width={142} height={142} rx={22} fill="#F6F7F9" />
        <Path
          d="M101.75 74.25L93.7778 66.2778C92.8089 65.3092 91.495 64.7651 90.125 64.7651C88.755 64.7651 87.4411 65.3092 86.4722 66.2778L63 89.75M60.4167 43.25H96.5833C99.4368 43.25 101.75 45.5632 101.75 48.4167V84.5833C101.75 87.4368 99.4368 89.75 96.5833 89.75H60.4167C57.5632 89.75 55.25 87.4368 55.25 84.5833V48.4167C55.25 45.5632 57.5632 43.25 60.4167 43.25ZM75.9167 58.75C75.9167 61.6035 73.6035 63.9167 70.75 63.9167C67.8965 63.9167 65.5833 61.6035 65.5833 58.75C65.5833 55.8965 67.8965 53.5833 70.75 53.5833C73.6035 53.5833 75.9167 55.8965 75.9167 58.75Z"
          stroke="#1F2937"
          strokeWidth={2.21429}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <G>
          <Rect x={93} y={81.5} width={16} height={16} rx={4} fill="white" />
          <Path
            d="M97.5 89.5H104.5M101 86V93"
            stroke="#1F2937"
            strokeWidth={0.753348}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </G>
      </Svg>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: padX,
          right: padX,
          // Room for fixed 14/20 — same band on iOS and Android.
          top: Math.min(96 * scale, height - LABEL_LINE - 10),
          bottom: 10,
          justifyContent: 'center',
        }}
      >
        <Text
          key={locale}
          style={{
            width: '100%',
            fontFamily: 'Rubik-Regular',
            fontSize: LABEL_FONT,
            lineHeight: LABEL_LINE,
            letterSpacing: 0,
            color: '#6B7280',
            textAlign: 'center',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          }}
          numberOfLines={2}
          allowFontScaling={false}
          maxFontSizeMultiplier={1}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

/** Dog type tile — day/night art follows theme. */
export function OnboardingDog(props: Props) {
  const { isDark } = useTheme();
  return <Art source={isDark ? DOG_DARK : DOG_DAY} {...props} />;
}

/** Cat type tile — day/night art follows theme. */
export function OnboardingCat(props: Props) {
  const { isDark } = useTheme();
  return <Art source={isDark ? CAT_DARK : CAT_DAY} {...props} />;
}
