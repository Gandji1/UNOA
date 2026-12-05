import 'server-only';
import { baseLanguage, catalogues, keys, missing, type Key } from '@unoa/domain/i18n';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { audit, transaction, type Queryable } from '@/lib/server/db';
import { boundedText, choice, day, ensure, flag, language, optional, Problem, text, uuid, type Input } from '@/lib/shared/validation';

// Languages an establishment offers, the words it prefers, its academic year
// and its non-working days (module I18N). The catalogue of strings is not
// edited here: it ships with the release. What is edited here is the choice of
// languages and the words that replace a shipped one for this establishment
// and the ones under it.

export const periodKinds = ['semester', 'term', 'session', 'break', 'exams', 'registration'] as const;
export const dayKinds = ['holiday', 'closure', 'exam_free'] as const;
export const calendarStates = ['draft', 'published', 'closed'] as const;

export interface Rights { read: boolean; write: boolean }

async function rights(store: Queryable, actor: string, scopeId: string) {
  const { rows } = await store.query<Rights>(`
    SELECT unoa.has_scope_permission($1, 'i18n.read', $2) AS read,
           unoa.has_scope_permission($1, 'i18n.write', $2) AS write
  `, [actor, scopeId]);
  return rows[0];
}

async function granted(store: Queryable, actor: string, scopeId: string, write: boolean) {
  const held = await rights(store, actor, scopeId);
  ensure(held?.read, 403, 'Périmètre inaccessible');
  if (write) ensure(held.write, 403, 'Action non autorisée sur ce périmètre');
  return held;
}

// Scopes the person may administer languages for.
export async function languageContexts(settings: IamSettings, actor: string) {
  const { rows } = await database(settings).query<{ id: string; label: string; nature: string }>(`
    SELECT scope.id, scope.label, kind.nature FROM unoa.scope
    JOIN unoa.scope_type AS kind ON kind.code = scope.type_code
    WHERE kind.nature IN ('platform', 'territory', 'jurisdiction', 'institution', 'centre')
      AND unoa.has_scope_permission($1, 'i18n.read', scope.id)
    ORDER BY kind.nature, scope.label LIMIT 200
  `, [actor]);
  return rows;
}

export interface LocaleRow {
  code: string; endonym: string; english_name: string; text_direction: 'ltr' | 'rtl';
  is_base: boolean; active: boolean;
}

export interface Overview {
  scope: { id: string; label: string };
  rights: Rights;
  locales: (LocaleRow & { shipped: boolean; missing: number })[];
  offered: { language: string; endonym: string; is_default: boolean; own: boolean }[];
  /** The language whose words are being edited. */
  editing: string;
  words: { key: string; shipped: string; value: string | null; note: string | null; own: boolean; falls: boolean }[];
  matched: number;
  fallbacks: number;
  calendars: {
    id: string; academic_year: string; label: string; starts_on: Date; ends_on: Date; time_zone: string; state: string;
    periods: { id: string; kind: string; label: string; starts_on: Date; ends_on: Date; ordinal: number }[];
  }[];
  days: { id: string; day: Date; label: string; kind: string; recurring: boolean; own: boolean }[];
}

export async function languageOverview(
  settings: IamSettings, actor: string, scopeId: string, editing: string, search: string,
): Promise<Overview> {
  const scope = uuid(scopeId);
  const store = database(settings);
  const held = await granted(store, actor, scope, false);
  const chosen = Object.hasOwn(catalogues, editing) ? editing : baseLanguage;
  const needle = search.trim().toLocaleLowerCase().slice(0, 80);

  const [label, locales, offered, own, overrides, calendars, periods, days] = await Promise.all([
    store.query<{ label: string }>('SELECT label FROM unoa.scope WHERE id = $1', [scope]),
    store.query<LocaleRow>('SELECT code, endonym, english_name, text_direction, is_base, active FROM unoa.locale ORDER BY is_base DESC, code'),
    store.query<{ language: string; endonym: string; is_default: boolean }>(
      'SELECT language, endonym, is_default FROM unoa.interface_locales($1) ORDER BY is_default DESC, language', [scope]),
    store.query<{ language: string }>('SELECT language FROM unoa.scope_locale WHERE scope_id = $1', [scope]),
    store.query<{ key: string; value: string; note: string | null; own: boolean }>(`
      SELECT resolved.key, resolved.value, resolved.note, resolved.scope_id = $1 AS own
        FROM (
          SELECT DISTINCT ON (translation.key) translation.key, translation.value, translation.note, translation.scope_id, chain.depth
            FROM unoa.translation
            JOIN unoa.scope_chain($1) AS chain ON chain.scope_id = translation.scope_id
           WHERE translation.language = $2
           ORDER BY translation.key, chain.depth
        ) AS resolved`, [scope, chosen]),
    store.query<Overview['calendars'][number]>(`
      SELECT id, academic_year, label, starts_on, ends_on, time_zone, state
        FROM unoa.academic_calendar WHERE scope_id = $1 ORDER BY academic_year DESC LIMIT 50`, [scope]),
    store.query<{ id: string; calendar_id: string; kind: string; label: string; starts_on: Date; ends_on: Date; ordinal: number }>(`
      SELECT period.* FROM unoa.calendar_period AS period
      JOIN unoa.academic_calendar AS calendar ON calendar.id = period.calendar_id
      WHERE calendar.scope_id = $1 ORDER BY period.ordinal`, [scope]),
    store.query<{ id: string; day: Date; label: string; kind: string; recurring: boolean; scope_id: string }>(`
      SELECT source.id, source.day, source.label, source.kind, source.recurring, source.scope_id
        FROM unoa.non_working_day AS source
        JOIN unoa.scope_chain($1) AS chain ON chain.scope_id = source.scope_id
       ORDER BY source.day LIMIT 300`, [scope]),
  ]);

  const words = new Map(overrides.rows.map(row => [row.key, row]));
  const shipped = catalogues[chosen] as Record<string, string>;
  const reference = catalogues[baseLanguage] as Record<string, string>;
  const listed = keys.filter(key => {
    if (!needle) return true;
    const value = (shipped[key] ?? reference[key] ?? '').toLocaleLowerCase();
    return key.includes(needle) || value.includes(needle) || (words.get(key)?.value ?? '').toLocaleLowerCase().includes(needle);
  });

  return {
    scope: { id: scope, label: label.rows[0]?.label ?? '' },
    rights: held,
    locales: locales.rows.map(row => ({
      ...row, shipped: Object.hasOwn(catalogues, row.code), missing: missing(row.code).length,
    })),
    offered: offered.rows.map(row => ({ ...row, own: own.rows.some(entry => entry.language === row.language) })),
    editing: chosen,
    matched: listed.length,
    words: listed.slice(0, 400).map(key => ({
      key,
      shipped: shipped[key] ?? reference[key],
      value: words.get(key)?.value ?? null,
      note: words.get(key)?.note ?? null,
      own: words.get(key)?.own ?? false,
      falls: !Object.hasOwn(shipped, key),
    })),
    fallbacks: missing(chosen).length,
    calendars: calendars.rows.map(row => ({ ...row, periods: periods.rows.filter(period => period.calendar_id === row.id) })),
    days: days.rows.map(row => ({ ...row, own: row.scope_id === scope })),
  };
}

const knownKey = (value: unknown) => {
  const key = String(value ?? '');
  ensure((keys as string[]).includes(key), 400, 'Clé de traduction inconnue');
  return key as Key;
};

const offeredLanguage = (value: unknown) => {
  const code = language(value);
  ensure(Object.hasOwn(catalogues, code), 422, 'La plateforme ne livre pas les textes de cette langue');
  return code;
};

export async function languageAction(
  settings: IamSettings, actor: string, action: string, input: Input, correlation: string,
) {
  const scopeId = uuid(input.scopeId);
  return transaction(settings, 'unoa.i18n.' + scopeId, async store => {
    await granted(store, actor, scopeId, true);

    if (action === 'offer-language') {
      const code = offeredLanguage(input.language);
      const first = await store.query<{ total: number }>('SELECT count(*)::int AS total FROM unoa.scope_locale WHERE scope_id = $1', [scopeId]);
      // The first language an establishment names becomes its default.
      await store.query('INSERT INTO unoa.scope_locale(scope_id, language, is_default, added_by) VALUES ($1, $2, $3, $4)',
        [scopeId, code, first.rows[0].total === 0, actor]);
      await audit(store, actor, scopeId, 'i18n.language_offered', correlation, null);
      return { scopeId, language: code };
    }

    if (action === 'default-language') {
      const code = offeredLanguage(input.language);
      const held = await store.query('SELECT 1 FROM unoa.scope_locale WHERE scope_id = $1 AND language = $2', [scopeId, code]);
      ensure(held.rowCount === 1, 404, 'Cette langue n’est pas proposée ici');
      await store.query('UPDATE unoa.scope_locale SET is_default = false WHERE scope_id = $1 AND is_default', [scopeId]);
      await store.query('UPDATE unoa.scope_locale SET is_default = true WHERE scope_id = $1 AND language = $2', [scopeId, code]);
      await audit(store, actor, scopeId, 'i18n.default_language', correlation, null);
      return { scopeId, language: code };
    }

    if (action === 'withdraw-language') {
      const code = language(input.language);
      const rest = await store.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM unoa.scope_locale WHERE scope_id = $1 AND language <> $2', [scopeId, code]);
      ensure(rest.rows[0].total > 0, 422, 'Un établissement garde au moins une langue');
      const removed = await store.query('DELETE FROM unoa.scope_locale WHERE scope_id = $1 AND language = $2 RETURNING is_default', [scopeId, code]);
      ensure(removed.rowCount === 1, 404, 'Cette langue n’est pas proposée ici');
      if (removed.rows[0].is_default) {
        await store.query(
          'UPDATE unoa.scope_locale SET is_default = true WHERE scope_id = $1 AND language = (SELECT min(language) FROM unoa.scope_locale WHERE scope_id = $1)',
          [scopeId]);
      }
      await audit(store, actor, scopeId, 'i18n.language_withdrawn', correlation, null);
      return { scopeId, language: code };
    }

    if (action === 'word') {
      const code = offeredLanguage(input.language);
      const key = knownKey(input.key);
      const value = boundedText(input.value, 2000, 'Votre mot');
      await store.query(`
        INSERT INTO unoa.translation(scope_id, language, key, value, note, updated_by) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (scope_id, language, key) DO UPDATE SET value = $4, note = $5, updated_at = now(), updated_by = $6
      `, [scopeId, code, key, value, optional(input.note, text(500, 'Pourquoi')), actor]);
      await audit(store, actor, scopeId, 'i18n.word_set', correlation, null);
      return { scopeId, language: code, key };
    }

    if (action === 'restore-word') {
      const code = language(input.language);
      const key = knownKey(input.key);
      const removed = await store.query('DELETE FROM unoa.translation WHERE scope_id = $1 AND language = $2 AND key = $3', [scopeId, code, key]);
      ensure(removed.rowCount === 1, 404, 'Aucun mot propre à cette clé');
      await audit(store, actor, scopeId, 'i18n.word_restored', correlation, null);
      return { scopeId, language: code, key };
    }

    if (action === 'open-year') {
      const year = String(input.academicYear ?? '');
      ensure(/^[0-9]{4}-[0-9]{4}$/.test(year), 400, 'Année universitaire invalide (format 2027-2028)');
      const starts = day(input.startsOn, 'Début');
      const ends = day(input.endsOn, 'Fin');
      ensure(ends > starts, 422, 'La fin de l’année suit son début');
      const zone = String(input.timeZone ?? '');
      ensure(Intl.supportedValuesOf('timeZone').includes(zone), 422, 'Fuseau horaire inconnu');
      const { rows } = await store.query<{ id: string }>(`
        INSERT INTO unoa.academic_calendar(scope_id, academic_year, label, starts_on, ends_on, time_zone, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id
      `, [scopeId, year, boundedText(input.label, 160, 'Intitulé'), starts, ends, zone, actor]);
      await audit(store, actor, scopeId, 'i18n.year_opened', correlation, rows[0].id);
      return { scopeId, id: rows[0].id };
    }

    if (action === 'year-state') {
      const calendar = uuid(input.calendarId);
      const state = choice(input.state, calendarStates, 'État de l’année');
      const changed = await store.query('UPDATE unoa.academic_calendar SET state = $3 WHERE id = $1 AND scope_id = $2', [calendar, scopeId, state]);
      ensure(changed.rowCount === 1, 404, 'Année introuvable sur ce périmètre');
      await audit(store, actor, scopeId, 'i18n.year_' + state, correlation, calendar);
      return { scopeId, id: calendar };
    }

    if (action === 'period') {
      const calendar = uuid(input.calendarId);
      const owned = await store.query('SELECT 1 FROM unoa.academic_calendar WHERE id = $1 AND scope_id = $2', [calendar, scopeId]);
      ensure(owned.rowCount === 1, 404, 'Année introuvable sur ce périmètre');
      const starts = day(input.startsOn, 'Début');
      const ends = day(input.endsOn, 'Fin');
      ensure(ends >= starts, 422, 'La fin de la période suit son début');
      const next = await store.query<{ rank: number }>(
        'SELECT coalesce(max(ordinal), 0) + 1 AS rank FROM unoa.calendar_period WHERE calendar_id = $1', [calendar]);
      ensure(next.rows[0].rank <= 100, 422, 'Trop de périodes dans cette année');
      const { rows } = await store.query<{ id: string }>(`
        INSERT INTO unoa.calendar_period(calendar_id, kind, label, starts_on, ends_on, ordinal)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
      `, [calendar, choice(input.kind, periodKinds, 'Nature de la période'), boundedText(input.label, 160, 'Intitulé'),
        starts, ends, next.rows[0].rank]);
      await audit(store, actor, scopeId, 'i18n.period_added', correlation, rows[0].id);
      return { scopeId, id: rows[0].id };
    }

    if (action === 'remove-period') {
      const period = uuid(input.periodId);
      const removed = await store.query(`
        DELETE FROM unoa.calendar_period WHERE id = $1 AND calendar_id IN (SELECT id FROM unoa.academic_calendar WHERE scope_id = $2)
      `, [period, scopeId]);
      ensure(removed.rowCount === 1, 404, 'Période introuvable sur ce périmètre');
      await audit(store, actor, scopeId, 'i18n.period_removed', correlation, period);
      return { scopeId, id: period };
    }

    if (action === 'non-working-day') {
      const date = day(input.day, 'Date');
      const recurring = flag(input.recurring);
      ensure(!(recurring && date.slice(5) === '02-29'), 422, 'Un 29 février ne peut pas revenir chaque année');
      const { rows } = await store.query<{ id: string }>(`
        INSERT INTO unoa.non_working_day(scope_id, day, label, kind, recurring, created_by)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
      `, [scopeId, date, boundedText(input.label, 160, 'Intitulé'), choice(input.kind, dayKinds, 'Nature du jour'), recurring, actor]);
      await audit(store, actor, scopeId, 'i18n.day_added', correlation, rows[0].id);
      return { scopeId, id: rows[0].id };
    }

    if (action === 'remove-day') {
      const target = uuid(input.dayId);
      const removed = await store.query('DELETE FROM unoa.non_working_day WHERE id = $1 AND scope_id = $2', [target, scopeId]);
      ensure(removed.rowCount === 1, 404, 'Jour introuvable sur ce périmètre');
      await audit(store, actor, scopeId, 'i18n.day_removed', correlation, target);
      return { scopeId, id: target };
    }

    throw new Problem(404, 'Opération inconnue');
  });
}
