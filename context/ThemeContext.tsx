import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { darkColors, lightColors, type ThemeColors } from '@/constants/theme';
import { localeEpoch, subscribeLocale } from '@/i18n';

const THEME_MODE_KEY = 'petto_theme_mode';

/** User-facing choice. `system` follows the OS appearance. */
export type ThemeMode = 'light' | 'dark' | 'system';

/** Concrete palette actually applied (never `system`). */
export type ThemeScheme = 'light' | 'dark';

interface ThemeContextValue {
  mode: ThemeMode;
  scheme: ThemeScheme;
  colors: ThemeColors;
  isDark: boolean;
  /** False until AsyncStorage preference has been read once. */
  ready: boolean;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  scheme: 'light',
  colors: lightColors,
  isDark: false,
  ready: false,
  setMode: () => {},
});

function resolveScheme(mode: ThemeMode, system: ColorSchemeName): ThemeScheme {
  if (mode === 'system') return system === 'dark' ? 'dark' : 'light';
  return mode;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // New installs / no saved preference → follow the OS. Never overwrite a
  // stored light/dark/system choice on launch.
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [ready, setReady] = useState(false);
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName>(
    Appearance.getColorScheme(),
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_MODE_KEY);
        if (cancelled) return;
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setModeState(saved);
        }
      } catch {
        // Stay on system.
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) =>
      setSystemScheme(colorScheme),
    );
    return () => sub.remove();
  }, []);

  /** Persist only when the user picks a theme in settings. */
  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(THEME_MODE_KEY, next).catch(() => {});
  }, []);

  const scheme = resolveScheme(mode, systemScheme);
  const isDark = scheme === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      scheme,
      colors: isDark ? darkColors : lightColors,
      isDark,
      ready,
      setMode,
    }),
    [mode, scheme, isDark, ready, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

/** Convenience — returns the active palette. */
export const useColors = (): ThemeColors => useContext(ThemeContext).colors;

/**
 * Build theme-aware styles at render time. Pass a factory that receives the
 * active palette and returns a StyleSheet; it's memoized per palette.
 *
 *   const makeStyles = (c: ThemeColors) => StyleSheet.create({ ... });
 *   const styles = useThemedStyles(makeStyles);
 */
export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const colors = useColors();
  const epoch = useSyncExternalStore(
    subscribeLocale,
    () => localeEpoch,
    () => localeEpoch,
  );
  return useMemo(() => factory(colors), [colors, factory, epoch]);
}
