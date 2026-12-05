import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { baseLanguage, known, translator, type Key, type Translator } from '@unoa/domain/i18n';
import type { Said } from './client';
import { iamSettings, type IamSettings } from '@/lib/iam/settings';
import { database, sessionAccount } from '@/lib/iam/sessions';
import { cookieName as authCookie } from '@/lib/iam/settings';
import { currentSite } from '@/lib/site/store';

// Which language an interface is rendered in, and in which words.
//
// Order of resolution, first answer wins: the choice kept in this browser, the
// preference the person saved, the default language of the establishment whose
// host was requested, the browser's own Accept-Language, then the base
// language. Only languages the establishment offers and whose strings ship with
// the release can be chosen (REQ-I18N-001, REQ-I18N-008).

export interface OfferedLanguage {
  language: string; endonym: string; english_name: string; text_direction: 'ltr' | 'rtl'; is_default: boolean;
}

export function languageCookie(settings: IamSettings | null) {
  return (settings?.origin.protocol === 'https:' ? '__Host-' : '') + 'unoa_langue';
}

export async function offeredLanguages(settings: IamSettings, scope: string | null) {
  const store = database(settings);
  const { rows } = scope
    ? await store.query<OfferedLanguage>('SELECT * FROM unoa.interface_locales($1) ORDER BY is_default DESC, language', [scope])
    : await store.query<OfferedLanguage>(
      `SELECT code AS language, endonym, english_name, text_direction, is_base AS is_default
         FROM unoa.locale WHERE active ORDER BY is_base DESC, code`);
  // A language offered in the database but whose strings are not in this
  // release is not offered to anyone: the catalogue is the authority. The
  // establishment's default comes first, then the base language, so a reader
  // with no preference never lands on a language chosen by alphabet.
  return rows.filter(row => known(row.language)).sort((left, right) =>
    Number(right.is_default) - Number(left.is_default)
    || Number(right.language === baseLanguage) - Number(left.language === baseLanguage)
    || left.language.localeCompare(right.language));
}

function fromHeader(accept: string | null, offered: OfferedLanguage[]) {
  for (const part of (accept ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
    if (!tag) continue;
    const match = offered.find(row => row.language.toLowerCase() === tag)
      ?? offered.find(row => row.language.split('-')[0].toLowerCase() === tag.split('-')[0]);
    if (match) return match.language;
  }
  return null;
}

export interface Resolved {
  language: string;
  offered: OfferedLanguage[];
  direction: 'ltr' | 'rtl';
  timeZone: string;
  dateStyle: 'long' | 'short' | 'numeric';
  scope: string | null;
  /** Where the language came from, shown on the preferences screen. */
  origin: 'cookie' | 'account' | 'institution' | 'browser' | 'base';
}

interface Preference { language: string | null; time_zone: string | null; date_style: 'long' | 'short' | 'numeric' }

export async function accountPreference(settings: IamSettings, actor: string) {
  const { rows } = await database(settings).query<Preference>(
    'SELECT language, time_zone, date_style FROM unoa.account_preference WHERE account_id = $1', [actor]);
  return rows[0] ?? null;
}

// The establishment's own time zone, taken from the academic year it published.
async function scopeTimeZone(settings: IamSettings, scope: string | null) {
  if (!scope) return null;
  const { rows } = await database(settings).query<{ time_zone: string }>(`
    SELECT calendar.time_zone FROM unoa.academic_calendar AS calendar
    JOIN unoa.scope_chain($1) AS chain ON chain.scope_id = calendar.scope_id
    WHERE calendar.state = 'published' ORDER BY chain.depth, calendar.starts_on DESC LIMIT 1
  `, [scope]).catch(() => ({ rows: [] as { time_zone: string }[] }));
  return rows[0]?.time_zone ?? null;
}

export const resolveLanguage = cache(async (): Promise<Resolved> => {
  const fallback: Resolved = {
    language: baseLanguage, offered: [], direction: 'ltr', timeZone: 'UTC', dateStyle: 'long', scope: null, origin: 'base',
  };
  const settings = iamSettings();
  if (!settings) return fallback;
  const [site, jar, list] = await Promise.all([currentSite(), cookies(), headers()]);
  const scope = site?.scope_id ?? null;
  const offered = await offeredLanguages(settings, scope).catch(() => []);
  if (offered.length === 0) return fallback;

  const actor = await sessionAccount(settings, jar.get(authCookie(settings, 'session'))?.value).catch(() => null);
  const preference = actor ? await accountPreference(settings, actor).catch(() => null) : null;

  const allowed = (value: string | null | undefined) =>
    value && offered.some(row => row.language === value) ? value : null;

  const chosen = allowed(jar.get(languageCookie(settings))?.value);
  const saved = allowed(preference?.language);
  // Only a list the establishment actually published carries a default; when
  // nobody chose, the reader's browser decides before the base language.
  const institution = offered.find(row => row.is_default)?.language ?? null;
  const browser = fromHeader(list.get('accept-language'), offered);

  // The language of the published marketing text is not the language of the
  // interface: the public site resolves its own text by Accept-Language.
  const [language, origin]: [string, Resolved['origin']] =
    chosen ? [chosen, 'cookie']
      : saved ? [saved, 'account']
        : institution ? [institution, 'institution']
          : browser ? [browser, 'browser']
            : [offered[0].language, 'base'];

  const zone = preference?.time_zone ?? await scopeTimeZone(settings, scope).catch(() => null) ?? 'UTC';
  return {
    language, offered, scope, origin,
    direction: offered.find(row => row.language === language)?.text_direction ?? 'ltr',
    timeZone: zone,
    dateStyle: preference?.date_style ?? 'long',
  };
});

// The words of the chosen language, with the establishment's overrides layered
// on top. One lookup per rendered page.
export interface Voice extends Translator {
  resolved: Resolved;
  /** A timestamp written in the reader's language and zone; null reads as "no end date". */
  moment(instant: Date | string | null | undefined): string;
}

export const speak = cache(async (): Promise<Voice> => {
  const resolved = await resolveLanguage();
  const settings = iamSettings();
  let overrides: Record<string, string> = {};
  if (settings && resolved.scope) {
    const { rows } = await database(settings).query<{ key: string; value: string }>(
      'SELECT key, value FROM unoa.translations($1, $2)', [resolved.scope, resolved.language],
    ).catch(() => ({ rows: [] as { key: string; value: string }[] }));
    overrides = Object.fromEntries(rows.map(row => [row.key, row.value]));
  }
  const voice = translator({
    language: resolved.language, direction: resolved.direction, dateStyle: resolved.dateStyle, overrides,
  });
  const moment = (instant: Date | string | null | undefined) =>
    instant ? voice.format.date(instant, resolved.timeZone, 'short') : voice.t('common.no_term');
  return { ...voice, resolved, moment };
});

// The words a client component asked for, with the locale and zone its own
// `Intl` needs. Only the keys it names travel to the browser.
export async function dictate(keys: readonly Key[]): Promise<Said> {
  const voice = await speak();
  return {
    words: Object.fromEntries(keys.map(key => [key, voice.t(key)])),
    locale: voice.resolved.language,
    timeZone: voice.resolved.timeZone,
    direction: voice.resolved.direction,
  };
}
