// Interface strings, number and date formats.
//
// The catalogue ships with the release, written in the base language and in
// every other language the platform offers: `en.ts` is typed against `fr.ts`,
// so a missing string is a type error rather than a word that falls back
// silently at runtime. What an establishment changes without a release — its
// own words for its own structures — arrives as overrides read from the
// database and layered on top (TDR §I18N).

import { fr } from './strings/fr.ts';
import { en } from './strings/en.ts';

export type Key = keyof typeof fr;
export type Catalogue = Record<Key, string>;

export const baseLanguage = 'fr';
export const catalogues: Record<string, Catalogue> = { fr, en };
export const keys = Object.keys(fr) as Key[];

export function known(language: string) {
  return Object.hasOwn(catalogues, language);
}

// A language tag may carry a region ("en-GB"); the catalogue is kept per
// language, so the region only steers the number and date formats.
export function catalogueOf(language: string): Catalogue {
  return catalogues[language] ?? catalogues[language.split('-')[0]] ?? catalogues[baseLanguage];
}

export type Values = Record<string, string | number>;

// Placeholders are written {name}. An unknown placeholder is left as written
// rather than swallowed, so the gap is visible in review.
export function fill(template: string, values?: Values) {
  if (!values) return template;
  return template.replaceAll(/\{([a-z][a-z0-9_]*)\}/gi, (whole, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : whole);
}

export interface Translator {
  language: string;
  direction: 'ltr' | 'rtl';
  /** The string for this key, with its placeholders filled. */
  t(key: Key, values?: Values): string;
  /** The string for a count: `<key>.one` at one, `<key>.other` beyond. */
  tn(key: string, count: number, values?: Values): string;
  /** True when the key has no string in the chosen language and falls back. */
  falls(key: Key): boolean;
  format: Formats;
}

export interface Formats {
  number(value: number, options?: Intl.NumberFormatOptions): string;
  date(instant: Date | string, timeZone: string, style?: 'long' | 'short' | 'numeric'): string;
  day(value: Date | string, timeZone?: string): string;
  time(instant: Date | string, timeZone: string): string;
  list(items: string[]): string;
  percent(value: number): string;
}

const dateStyles = {
  long: { dateStyle: 'full', timeStyle: 'short' },
  short: { dateStyle: 'medium', timeStyle: 'short' },
  numeric: { dateStyle: 'short', timeStyle: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export function formats(locale: string, style: 'long' | 'short' | 'numeric' = 'long'): Formats {
  return {
    number: (value, options) => new Intl.NumberFormat(locale, options).format(value),
    date: (instant, timeZone, chosen = style) =>
      new Intl.DateTimeFormat(locale, { ...dateStyles[chosen], timeZone }).format(new Date(instant)),
    day: (value, timeZone) => new Intl.DateTimeFormat(locale, {
      dateStyle: style === 'numeric' ? 'short' : 'long', timeZone,
    }).format(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00Z') : new Date(value)),
    time: (instant, timeZone) => new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone }).format(new Date(instant)),
    list: items => new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items),
    percent: value => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(value),
  };
}

export interface TranslatorInput {
  language: string;
  /** Region-qualified tag used for numbers and dates, e.g. "fr-BJ". */
  locale?: string;
  direction?: 'ltr' | 'rtl';
  dateStyle?: 'long' | 'short' | 'numeric';
  /** Words an establishment prefers, read from the database. */
  overrides?: Record<string, string>;
}

// Resolution order for one key: the establishment's override in the chosen
// language, then the shipped catalogue of that language, then the base
// language. Nothing is ever rendered as a raw key.
export function translator(input: TranslatorInput): Translator {
  const language = known(input.language) || known(input.language.split('-')[0]) ? input.language : baseLanguage;
  const chosen = catalogueOf(language);
  const base = catalogues[baseLanguage];
  const overrides = input.overrides ?? {};
  const locale = input.locale ?? language;
  const read = (key: string) => overrides[key] ?? (chosen as Record<string, string>)[key] ?? (base as Record<string, string>)[key];
  const plural = new Intl.PluralRules(locale);
  return {
    language,
    direction: input.direction ?? 'ltr',
    t: (key, values) => fill(read(key) ?? key, values),
    tn: (key, count, values) => {
      const form = plural.select(count);
      const text = read(key + '.' + form) ?? read(key + '.other') ?? read(key) ?? key;
      return fill(text, { count, ...values });
    },
    falls: key => !Object.hasOwn(overrides, key) && !Object.hasOwn(chosen, key),
    format: formats(locale, input.dateStyle),
  };
}

// Keys the catalogue of a language is missing, for the translation editor.
export function missing(language: string) {
  const chosen = catalogues[language];
  if (!chosen) return keys;
  return keys.filter(key => !Object.hasOwn(chosen, key));
}
