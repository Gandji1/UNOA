import type { NextRequest } from 'next/server';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { privateJson, problem, redirectTo, unavailable } from '@/lib/server/responses';
import { readInput, storageError } from '@/lib/server/request';
import { choice, ensure, optional, Problem, text } from '@/lib/shared/validation';
import { transaction } from '@/lib/server/db';
import { languageCookie, offeredLanguages, resolveLanguage } from '@/lib/i18n/locale';
import { currentSite } from '@/lib/site/store';

// The language of the interface and the way this person reads dates.
//
// A visitor who is not signed in may still switch language: the choice stays in
// a cookie of their own browser. Someone signed in has it saved as well, so it
// follows them to their other devices. Only a language the establishment offers
// is accepted, and only a real IANA time zone.

const path = '/api/v1/me/preferences';
const zones = new Set(Intl.supportedValuesOf('timeZone'));

// Where the form returns to: a path of this site, never elsewhere.
function returnPath(value: unknown) {
  const target = typeof value === 'string' ? value : '';
  return target.startsWith('/') && !target.startsWith('//') && !/[\r\n\\]/.test(target) ? target : '/preferences';
}

export async function POST(request: NextRequest) {
  const settings = iamSettings();
  if (!settings) return unavailable(path);
  if (request.headers.get('origin') !== settings.origin.origin) {
    return problem(403, 'Origine de la demande refusée', path);
  }
  const type = request.headers.get('content-type')?.split(';', 1)[0].trim();
  const form = type === 'application/x-www-form-urlencoded';
  let back = returnPath(request.nextUrl.searchParams.get('return'));
  try {
    ensure(form || type === 'application/json', 415, 'Format de requête non pris en charge');
    const input = await readInput(request, form);
    back = returnPath(input.return ?? back);
    const site = await currentSite();
    const offered = await offeredLanguages(settings, site?.scope_id ?? null);
    ensure(offered.length > 0, 503, 'Aucune langue disponible');

    const wanted = optional(input.langue, text(12, 'Langue'));
    if (wanted !== null) {
      ensure(offered.some(row => row.language === wanted), 422, 'Langue non proposée par l’établissement');
    }
    const zone = optional(input.fuseau, text(64, 'Fuseau horaire'));
    if (zone !== null) ensure(zones.has(zone), 422, 'Fuseau horaire inconnu');
    const style = optional(input.dates, value => choice(value, ['long', 'short', 'numeric'] as const, 'Écriture des dates'));
    ensure(wanted !== null || zone !== null || style !== null, 400, 'Aucune préférence à enregistrer');

    const actor = await sessionAccount(settings, request.cookies.get(cookieName(settings, 'session'))?.value).catch(() => null);
    if (actor) {
      // The row carries the three preferences together; a field left out keeps
      // the value already saved.
      await transaction(settings, 'preference:' + actor, async store => {
        await store.query(`
          INSERT INTO unoa.account_preference(account_id, language, time_zone, date_style)
          VALUES ($1, $2, $3, coalesce($4, 'long'))
          ON CONFLICT (account_id) DO UPDATE SET
            language = coalesce($2, unoa.account_preference.language),
            time_zone = coalesce($3, unoa.account_preference.time_zone),
            date_style = coalesce($4, unoa.account_preference.date_style),
            updated_at = now()
        `, [actor, wanted, zone, style]);
      });
    }

    const current = await resolveLanguage();
    const url = new URL(back, settings.origin);
    url.searchParams.set('message', 'saved');
    const response = form ? redirectTo(url) : privateJson({ language: wanted ?? current.language });
    if (wanted !== null) {
      response.headers.append('set-cookie', [
        `${languageCookie(settings)}=${wanted}`,
        'Path=/', 'Max-Age=31536000', 'SameSite=Lax',
        ...(settings.origin.protocol === 'https:' ? ['Secure'] : []),
      ].join('; '));
    }
    return response;
  } catch (error) {
    const outcome = error instanceof Problem ? error : storageError(error, 'unoa-preference-storage', 'Service temporairement indisponible');
    if (form) {
      const url = new URL(back, settings.origin);
      url.searchParams.set('error', String(outcome.status));
      return redirectTo(url);
    }
    return problem(outcome.status, outcome.message, path);
  }
}
