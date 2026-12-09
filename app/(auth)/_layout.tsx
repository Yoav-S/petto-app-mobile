import { Stack } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { sideAnimation } from '@/constants/screenAnimations';

export default function AuthLayout() {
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
      <Stack.Screen name="email" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="verify-email" />
      <Stack.Screen name="your-name" />
    </Stack>
  );
}
