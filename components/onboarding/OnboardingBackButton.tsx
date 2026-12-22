import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '@/context/ThemeContext';
import { t } from '@/i18n';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import { chevronBackIcon } from '@/utils/rtl';

/** Onboarding back control — shared 32×32 surface chip. */
export default function OnboardingBackButton({
  onPress,
  style,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return (
    <HeaderIconButton
      onPress={onPress}
      style={style}
      accessibilityLabel={t('petOnboarding.back')}
    >
      <Ionicons name={chevronBackIcon()} size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
    </HeaderIconButton>
  );
}
