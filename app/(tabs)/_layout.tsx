import { Stack } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { sideAnimation } from '@/constants/screenAnimations';

export default function TabLayout() {
  useLocale();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: sideAnimation(),
      }}
    >
      <Stack.Screen name="index" />
    </Stack>
  );
}
