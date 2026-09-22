import React, { createContext, useContext, useMemo } from 'react';

import { en, type Dict } from './en';
import { ur } from './ur';

export type UiLanguage = 'en' | 'ur';
export type Direction = 'ltr' | 'rtl';

/** Dotted paths into the dictionary — `today.overdue`, `a11y.micButton`, … */
type Paths<T> = T extends string
  ? never
  : {
      [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
    }[keyof T & string];

export type TKey = Paths<Dict>;
export type TParams = Record<string, string | number>;

const dictionaries: Record<UiLanguage, unknown> = { en, ur };

const EASTERN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Converts 0-9 in a string to Urdu-Indic digits. */
export function toEasternDigits(value: string): string {
  return value.replace(/[0-9]/g, (d) => EASTERN_DIGITS[Number(d)]);
}

function lookup(dict: unknown, key: string): string | undefined {
  const parts = key.split('.');
  let node: unknown = dict;
  for (const part of parts) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function interpolate(template: string, params?: TParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/**
 * Pure translator. Falls back to English, then to the key itself — a missing
 * string shows up as a visible key rather than an empty box.
 */
export function translate(language: UiLanguage, key: TKey, params?: TParams): string {
  const primary = lookup(dictionaries[language], key);
  const template = primary ?? lookup(en, key) ?? key;
  return interpolate(template, params);
}

export function directionFor(language: UiLanguage): Direction {
  return language === 'ur' ? 'rtl' : 'ltr';
}

export type I18n = {
  language: UiLanguage;
  direction: Direction;
  isRTL: boolean;
  t: (key: TKey, params?: TParams) => string;
  /** Formats a number honouring the user's digit preference. */
  n: (value: number | string) => string;
};

const I18nContext = createContext<I18n>({
  language: 'en',
  direction: 'ltr',
  isRTL: false,
  t: (key, params) => translate('en', key, params),
  n: (value) => String(value),
});

export function I18nProvider({
  language,
  easternDigits,
  children,
}: {
  language: UiLanguage;
  easternDigits: boolean;
  children: React.ReactNode;
}) {
  const value = useMemo<I18n>(() => {
    const n = (input: number | string) => {
      const raw = String(input);
      return easternDigits ? toEasternDigits(raw) : raw;
    };
    return {
      language,
      direction: directionFor(language),
      isRTL: language === 'ur',
      t: (key, params) => {
        const out = translate(language, key, params);
        return easternDigits ? toEasternDigits(out) : out;
      },
      n,
    };
  }, [language, easternDigits]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}

/** Convenience for components that only need the translator. */
export function useT() {
  return useI18n().t;
}
