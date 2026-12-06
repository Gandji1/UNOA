import 'server-only';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { audit } from '@/lib/server/db';
import { Problem, ensure } from '@/lib/shared/validation';

// Recherche globale. Toute la décision — ce qui existe, ce qui correspond, ce
// que le lecteur a le droit de voir — est prise par `unoa.search_all` en base.
// Ce module ne fait que borner la saisie et nommer les natures connues.

export interface Hit {
  kind: string;
  entity_id: string;
  scope_id: string;
  scope_label: string;
  title: string;
  subtitle: string | null;
  href: string;
  rank: number;
  happened_at: Date | null;
}

export interface Tally { kind: string; total: number }

export interface Results {
  phrase: string;
  kind: string | null;
  hits: Hit[];
  tallies: Tally[];
  total: number;
  /** Vrai quand le plafond est atteint : l'écran invite alors à préciser. */
  truncated: boolean;
}

export const pageSize = 40;
const maxPhrase = 120;

// Les natures viennent de la base, qui les relie à la permission qui les
// gouverne : ajouter une nature ne demande aucune retouche ici.
export async function searchKinds(settings: IamSettings) {
  const { rows } = await database(settings).query<{ code: string }>(
    'SELECT code FROM unoa.search_kind ORDER BY ordinal');
  return rows.map(row => row.code);
}

export function readPhrase(value: unknown) {
  const phrase = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  ensure(phrase.length <= maxPhrase, 400, 'Recherche trop longue');
  return phrase;
}

export async function search(
  settings: IamSettings, actor: string, rawPhrase: unknown, rawKind: unknown, correlation: string,
): Promise<Results> {
  const phrase = readPhrase(rawPhrase);
  const store = database(settings);
  const kinds = await searchKinds(settings);
  const kind = typeof rawKind === 'string' && rawKind !== '' ? rawKind : null;
  if (kind !== null && !kinds.includes(kind)) throw new Problem(400, 'Nature de résultat inconnue');

  // Une phrase vide n'est pas une erreur : l'écran s'ouvre sans résultat.
  if (phrase === '') return { phrase, kind, hits: [], tallies: [], total: 0, truncated: false };

  const [hits, tallies] = await Promise.all([
    store.query<Hit>('SELECT * FROM unoa.search_all($1, $2, $3, $4)',
      [actor, phrase, kind ? [kind] : null, pageSize]),
    store.query<Tally>('SELECT * FROM unoa.search_counts($1, $2)', [actor, phrase]),
  ]);

  // La recherche est une lecture transversale : elle est tracée une fois, avec
  // le nombre de résultats rendus, jamais avec la phrase elle-même, qui peut
  // porter le nom d'une personne.
  await audit(store, actor, null, 'search.query', correlation, null)
    .catch(() => console.error('unoa-search-audit'));

  return {
    phrase, kind,
    hits: hits.rows,
    tallies: tallies.rows.sort((left, right) => kinds.indexOf(left.kind) - kinds.indexOf(right.kind)),
    total: tallies.rows.reduce((sum, row) => sum + row.total, 0),
    truncated: hits.rows.length >= pageSize,
  };
}
