import 'server-only';
import { baseLanguage, translator, type Translator } from '@unoa/domain/i18n';
import type { Queryable } from '@/lib/server/db';

// The voice of a document the platform writes and keeps: minutes, a transcript,
// a CSV export, an audit trail. A page has a reader, so it speaks the reader's
// language; a stored document has none, and its words are settled once, in the
// language the establishment publishes in, with its own terminology. A later
// reader sees the document as it was sealed, which is what a signature and a
// fingerprint are for.
export async function documentVoice(store: Queryable, scopeId: string | null): Promise<Translator> {
  if (!scopeId) return translator({ language: baseLanguage });
  const chosen = await store.query<{ language: string }>(
    'SELECT language FROM unoa.interface_locales($1) WHERE is_default LIMIT 1', [scopeId],
  ).catch(() => ({ rows: [] as { language: string }[] }));
  const language = chosen.rows[0]?.language ?? baseLanguage;
  const overrides = await store.query<{ key: string; value: string }>(
    'SELECT key, value FROM unoa.translations($1, $2)', [scopeId, language],
  ).catch(() => ({ rows: [] as { key: string; value: string }[] }));
  return translator({ language, overrides: Object.fromEntries(overrides.rows.map(row => [row.key, row.value])) });
}

// The voice of a document made for one person — a CV, a personal statement.
// It follows the language they chose for themselves, so their own document
// reads as they read the platform.
export async function personVoice(store: Queryable, accountId: string): Promise<Translator> {
  const { rows } = await store.query<{ language: string | null }>(
    'SELECT language FROM unoa.account_preference WHERE account_id = $1', [accountId],
  ).catch(() => ({ rows: [] as { language: string | null }[] }));
  return translator({ language: rows[0]?.language ?? baseLanguage });
}

// The voice of a machine-readable diagnostic: the `title` of a problem+json
// answer, which RFC 9457 addresses to the developer of the client, not to the
// person at the screen (a browser form never shows it — the studio redirects
// with a status the catalogue reads, REQ-I18N-010, ADR-0018). It is settled in
// the platform's base language so one wording identifies one refusal.
export const diagnostic = translator({ language: baseLanguage });
