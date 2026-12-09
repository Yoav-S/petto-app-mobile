import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';

import en from '../locales/en.json';
import he from '../locales/he.json';
import ro from '../locales/ro.json';
import ru from '../locales/ru.json';

type Translations = typeof en;

/** Order shown in the Language settings screen. */
export const SUPPORTED_LOCALES = ['en', 'ro', 'ru', 'he'] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

const locales: Record<string, Translations> = {
  en,
  ro: ro as Translations,
  ru: ru as Translations,
  he: he as Translations,
};

export const RTL_LOCALES = ['he', 'ar'] as const;

export function localeIsRTL(locale: AppLocale): boolean {
  return (RTL_LOCALES as readonly string[]).includes(locale);
}

function resolveInitialLocale(): AppLocale {
  const device = getLocales()[0]?.languageCode ?? 'en';
  return (SUPPORTED_LOCALES as readonly string[]).includes(device)
    ? (device as AppLocale)
    : 'en';
}

// `currentLocale` / `isRTL` are live bindings — reassigned by `setActiveLocale`.
export let currentLocale: AppLocale = resolveInitialLocale();
export let isRTL = localeIsRTL(currentLocale);

/** Bumps on every locale change so style hooks can rememoize without a reload. */
export let localeEpoch = 0;

const localeListeners = new Set<() => void>();

export function subscribeLocale(listener: () => void): () => void {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

/**
 * Layout direction is owned in JS (root View `direction` + locale `isRTL`).
 * Keep native forceRTL off so LTR↔RTL can flip mid-session without a reload.
 * Physical left/right stay physical so text helpers map start/end explicitly.
 */
I18nManager.allowRTL(true);
I18nManager.swapLeftAndRightInRTL(false);
if (I18nManager.isRTL) {
  I18nManager.forceRTL(false);
}

/** Switch the active language used by `t()`. Layout remirrors via React, no reload. */
export function setActiveLocale(locale: AppLocale): void {
  if (!locales[locale]) return;
  if (locale === currentLocale) return;
  currentLocale = locale;
  isRTL = localeIsRTL(locale);
  localeEpoch += 1;
  localeListeners.forEach((listener) => listener());
}

function lookup(source: Translations | undefined, keys: string[]): unknown {
  let result: any = source;
  for (const k of keys) {
    result = result?.[k];
  }
  return result;
}

export function t(key: string, forLocale: AppLocale = currentLocale): string {
  const keys = key.split('.');
  const value = lookup(locales[forLocale], keys);
  if (value != null) return value as string;
  const fallback = lookup(locales.en, keys);
  return (fallback as string) ?? key;
}
