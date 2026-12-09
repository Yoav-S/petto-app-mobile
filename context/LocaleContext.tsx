import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import {
  SUPPORTED_LOCALES,
  currentLocale,
  localeIsRTL,
  setActiveLocale,
  t as translateKey,
  type AppLocale,
} from '@/i18n';

const LOCALE_KEY = 'petto_locale';

interface LocaleContextValue {
  locale: AppLocale;
  isRTL: boolean;
  setLocale: (locale: AppLocale) => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: currentLocale,
  isRTL: localeIsRTL(currentLocale),
  setLocale: () => {},
});

function isSupported(value: string | null): value is AppLocale {
  return !!value && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/**
 * In-app UI language. Soft keyboard stays on the system/IME language.
 * Hebrew flips layout instantly via root View `direction` — no app reload.
 */
export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(currentLocale);
  const [ready, setReady] = useState(false);
  const rtl = localeIsRTL(locale);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await SplashScreen.preventAutoHideAsync().catch(() => {});
        const saved = await AsyncStorage.getItem(LOCALE_KEY);
        const next = isSupported(saved) ? saved : currentLocale;
        setActiveLocale(next);
        if (cancelled) return;
        setLocaleState(next);
      } catch {
        // Keep boot locale.
      } finally {
        if (!cancelled) {
          setReady(true);
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState((prev) => {
      if (prev === next) return prev;
      AsyncStorage.setItem(LOCALE_KEY, next).catch(() => {});
      setActiveLocale(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    setActiveLocale(locale);
  }, [locale, ready]);

  const value = useMemo(
    () => ({ locale, isRTL: rtl, setLocale }),
    [locale, rtl, setLocale],
  );

  if (!ready) return null;

  return (
    <LocaleContext.Provider value={value}>
      <View
        style={[styles.root, { direction: rtl ? 'rtl' : 'ltr' }]}
        collapsable={false}
      >
        {children}
      </View>
    </LocaleContext.Provider>
  );
}

export const useLocale = () => useContext(LocaleContext);

/**
 * Translate with a live locale subscription so copy updates immediately
 * (React Compiler will not freeze strings across language changes).
 */
export function useT() {
  const { locale } = useLocale();
  return useCallback((key: string) => translateKey(key, locale), [locale]);
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
