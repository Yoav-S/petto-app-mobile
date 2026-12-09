import { Stack } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { sideAnimation } from '@/constants/screenAnimations';

export default function BusinessLayout() {
  useLocale();
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: sideAnimation(),
        animationTypeForReplace: 'push',
        gestureEnabled: true,
      }}
    >
      <Stack.Screen
        name="[id]/index"
        dangerouslySingular={(_name, params) =>
          `${params.id ?? ''}:${params.locationId ?? ''}`
        }
      />
    </Stack>
  );
}
