import { type ThemeColors } from '@/constants/theme';
import { useColors, useThemedStyles, useTheme } from '@/context/ThemeContext';
import { t } from '@/i18n';
import { formatPetAge } from '@/utils/localeFormat';
import { Ionicons } from '@expo/vector-icons';
import { Pencil } from 'lucide-react-native';
import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { chevronBackIcon, headerRowDirection, readingRTL, textAlignStart } from '@/utils/rtl';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useImageStatusBarStyle } from '@/hooks/useImageStatusBarStyle';
import {
  useStatusBarOverride,
  type SystemBarContentStyle,
} from '@/context/SystemBarsContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { BlurViewProps } from 'expo-blur';
import { petPhotoRecyclingKey, petPhotoSource, prefetchPetPhoto } from '@/utils/petPhotoSource';
import PetPhotoImage from '@/components/ui/PetPhotoImage';
import HeaderIconButton from '@/components/ui/HeaderIconButton';
import { useHomePanelLayout } from '@/hooks/useHomePanelLayout';

const blurModule = requireOptionalNativeModule('ExpoBlurView')
  ? (require('expo-blur') as { BlurView?: React.ComponentType<BlurViewProps>; default?: React.ComponentType<BlurViewProps> })
  : null;
const BlurView = blurModule?.BlurView ?? blurModule?.default ?? null;
const COVER_FADE_HEIGHT = 112;

import {
  DESIGN_COVER_HEIGHT,
  PAGE_HORIZONTAL_PADDING,
} from '@/constants/layout';

interface PetHeaderProps {
  pet: {
    id: string;
    name: string;
    type?: string | null;
    breed?: string | null;
    birth_date?: string | null;
    photo_url?: string | null;
  } | null;
  loading: boolean;
  onSwitchPress: () => void;
  onEditProfile?: () => void;
  onReturnHome?: () => void;
  switchOpen?: boolean;
  children?: React.ReactNode;
}

function calculateAge(birthDateString?: string): string {
  if (!birthDateString) return '';
  const birthDate = new Date(birthDateString);
  const today = new Date();
  let years = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    years--;
  }
  const months =
    (today.getFullYear() - birthDate.getFullYear()) * 12 +
    today.getMonth() -
    birthDate.getMonth();
  return formatPetAge(years, months);
}

export default function PetHeader({
  pet,
  loading,
  onSwitchPress,
  onEditProfile,
  onReturnHome,
  switchOpen = false,
  children,
}: PetHeaderProps) {
  const colors = useColors();
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const rtl = readingRTL();
  const rowDir = headerRowDirection(rtl);
  const copyAlign = textAlignStart();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, structuralScale, contentWidth } = useResponsiveLayout();
  const { cardsBottomInset } = useHomePanelLayout();
  const fadeAnim = useRef(new Animated.Value(0.4)).current;

  const coverHeight = Math.round(DESIGN_COVER_HEIGHT * structuralScale);
  const nameBlockWidth = Math.min(screenWidth - PAGE_HORIZONTAL_PADDING * 2, contentWidth);
  const coverSource = useMemo(
    () => petPhotoSource(pet),
    [pet?.id, pet?.photo_url, pet?.type],
  );

  useEffect(() => {
    void prefetchPetPhoto(pet?.photo_url);
  }, [pet?.photo_url]);
  const themeBarStyle: SystemBarContentStyle = isDark ? 'light' : 'dark';
  const imageContrast = useImageStatusBarStyle(coverSource, themeBarStyle);
  const barStyle: SystemBarContentStyle = loading ? themeBarStyle : pet ? imageContrast.style : 'dark';
  useStatusBarOverride(barStyle);
  const fadeId = `cover-fade-${useId().replace(/:/g, '')}`;
  useEffect(() => {
    if (loading) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(fadeAnim, { toValue: 0.4, duration: 800, useNativeDriver: true }),
        ]),
      ).start();
    } else {
      fadeAnim.stopAnimation();
      fadeAnim.setValue(1);
    }
  }, [loading, fadeAnim]);

  const canSwitch = Boolean(pet);
  const petAge = calculateAge(pet?.birth_date ?? undefined);
  const metaChip = (label: string, shrink = false) => (
    <View style={[styles.metaBubble, shrink && styles.metaBubbleShrink]} collapsable={false}>
      {BlurView ? (
        <BlurView
          pointerEvents="none"
          intensity={40}
          tint="light"
          blurReductionFactor={1}
          experimentalBlurMethod="dimezisBlurView"
          style={styles.metaBlur}
        />
      ) : null}
      <View pointerEvents="none" style={styles.metaFill} />
      <Text
        style={[styles.metaText, shrink && styles.metaTextShrink]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View style={[styles.cover, { height: coverHeight }]} pointerEvents="auto">
        <View style={styles.coverPressable}>
          {loading ? (
            <PetPhotoImage forceLoading style={styles.coverImage} />
          ) : pet ? (
            <PetPhotoImage
              recyclingKey={petPhotoRecyclingKey(pet)}
              source={coverSource}
              style={styles.coverImage}
              contentFit="cover"
              accessibilityLabel={pet.name ? `${pet.name} photo` : 'Pet photo'}
            />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Ionicons name="paw" size={72} color={colors.secondaryText} />
            </View>
          )}
        </View>

        <View pointerEvents="none" style={styles.coverFade}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#363636" stopOpacity={0} />
                <Stop offset="1" stopColor="#000000" stopOpacity={0.3} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${fadeId})`} />
          </Svg>
        </View>

        <View
          style={[
            styles.identity,
            { maxWidth: nameBlockWidth },
            rtl ? styles.identityRtl : styles.identityLtr,
          ]}
          pointerEvents="box-none"
        >
          {loading ? (
            <View>
              <Animated.View style={[styles.nameSkeleton, { opacity: fadeAnim }]} />
              <Animated.View style={[styles.subtitleSkeleton, { opacity: fadeAnim }]} />
            </View>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.nameRow, rowDir]}
                onPress={canSwitch ? onSwitchPress : undefined}
                activeOpacity={canSwitch ? 0.7 : 1}
                disabled={!canSwitch}
              >
                <Text style={[styles.name, copyAlign]} numberOfLines={1} ellipsizeMode="tail">
                  {pet?.name ?? t('home.noPet')}
                </Text>
                {canSwitch ? (
                  <Ionicons
                    name={switchOpen ? 'chevron-up' : 'chevron-down'}
                    size={24}
                    color="#FFFFFF"
                  />
                ) : null}
              </TouchableOpacity>
              {pet && (pet.breed || petAge) ? (
                <View style={[styles.metaRow, rowDir, rtl ? styles.metaRowRtl : styles.metaRowLtr]}>
                  {pet.breed ? metaChip(pet.breed, true) : null}
                  {petAge ? metaChip(petAge) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
      </View>

      <View style={[styles.actionBar, rowDir, { top: insets.top }]}>
        <HeaderIconButton
          onPress={onReturnHome}
          accessibilityLabel={t('profile.return_home')}
        >
          <Ionicons
            name={chevronBackIcon()}
            size={24}
            color={colors.primaryText}
            style={[styles.backIcon, readingRTL() ? styles.backIconRtl : null]}
          />
        </HeaderIconButton>
        <HeaderIconButton
          onPress={onEditProfile}
          accessibilityLabel={t('profile.edit_profile')}
        >
          <Pencil size={18} color={colors.primaryText} strokeWidth={2} />
        </HeaderIconButton>
      </View>

      <View
        style={[styles.panelBody, { paddingBottom: cardsBottomInset }]}
        pointerEvents="box-none"
      >
        <View style={styles.handleRow} pointerEvents="none">
          <View style={styles.handle} />
        </View>
        {children}
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: c.panel,
  },
  cover: {
    width: '100%',
    backgroundColor: 'transparent',
    overflow: 'hidden',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  coverPressable: {
    width: '100%',
    height: '100%',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: COVER_FADE_HEIGHT,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    zIndex: 2,
  },
  coverPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8E2D8',
  },
    actionBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      overflow: 'visible',
      height: 44,
      alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_HORIZONTAL_PADDING,
    paddingVertical: 6,
    zIndex: 4,
  },
  backIcon: {
    // Ionicons chevron is optically heavy toward the tip; nudge toward start.
    marginLeft: -1,
    textAlign: 'center',
  },
  backIconRtl: {
    marginLeft: 0,
    marginRight: -1,
  },
    identity: {
      position: 'absolute',
      bottom: 20,
      gap: 6,
      zIndex: 3,
    },
    identityLtr: {
      left: PAGE_HORIZONTAL_PADDING,
    },
    identityRtl: {
      right: PAGE_HORIZONTAL_PADDING,
    },
  panelBody: {
    overflow: 'visible',
    flex: 1,
    paddingTop: 32,
    paddingHorizontal: PAGE_HORIZONTAL_PADDING,
    backgroundColor: c.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handleRow: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 100,
    backgroundColor: c.border,
  },
    nameRow: {
      maxWidth: '100%',
      alignItems: 'center',
      gap: 8,
    },
  name: {
    flexShrink: 1,
    fontFamily: 'Rubik-Regular',
    fontSize: 36,
    lineHeight: 44,
    color: '#FFFFFF',
  },
    metaRow: {
      maxWidth: '100%',
      flexWrap: 'nowrap',
      alignItems: 'center',
      gap: 8,
    },
    metaRowLtr: {
      alignSelf: 'flex-start',
    },
    metaRowRtl: {
      alignSelf: 'flex-end',
    },
    metaBubble: {
      flexGrow: 0,
      flexShrink: 0,
      height: 28,
      boxSizing: 'border-box',
      borderRadius: 10,
      paddingTop: 4,
      paddingRight: 8,
      paddingBottom: 4,
      paddingLeft: 8,
      gap: 4,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
    },
  metaBubbleShrink: {
    flexShrink: 1,
    minWidth: 0,
  },
  metaBlur: {
    ...StyleSheet.absoluteFillObject,
  },
  metaFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF33',
  },
  metaText: {
    flexGrow: 0,
    flexShrink: 0,
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    lineHeight: Platform.OS === 'ios' ? 16 : 20,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: '#FFFFFF',
    backgroundColor: 'transparent',
  },
  metaTextShrink: {
    flexShrink: 1,
  },
  nameSkeleton: {
    width: 160,
    height: 28,
    borderRadius: 6,
    backgroundColor: c.border,
    marginBottom: 8,
  },
  subtitleSkeleton: {
    width: 120,
    height: 14,
    borderRadius: 6,
    backgroundColor: c.border,
  },
});
