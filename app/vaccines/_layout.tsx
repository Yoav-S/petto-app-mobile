import { Stack } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useLocale } from '@/context/LocaleContext';
import { CREATE_SCREEN_OPTIONS, sideAnimation } from '@/constants/screenAnimations';

export default function VaccinesLayout() {
  useLocale();
  const { colors } = useTheme();
  const stackAnimation = sideAnimation();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: stackAnimation,
      }}
    >
      <Stack.Screen
        name="add"
        options={({ route, navigation }) =>
          // Opened from outside, the whole vaccines stack is already presented
          // as the create modal by the root layout.
          navigation.getState().routes[0]?.key === route.key
            ? { animation: stackAnimation }
            : CREATE_SCREEN_OPTIONS
        }
      />
    </Stack>
  );
}
