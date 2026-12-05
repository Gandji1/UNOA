import 'server-only';
import { ensure } from '@/lib/shared/validation';
import { diagnostic } from '@/lib/i18n/document';
import type { Queryable } from '@/lib/server/db';
import type { Key } from '@unoa/domain/i18n';

// Administrative cascade (ADR-0016): one creates only under the scope where one
// is directly named; upper levels read and monitor but do not create below.
const refusals: Record<string, Key> = {
  territory: 'casc.refusals_label.territory',
  institution: 'casc.refusals_label.institution',
  centre: 'casc.refusals_label.centre',
  faculty: 'casc.refusals_label.faculty',
  department: 'casc.refusals_label.department',
  catalog: 'casc.refusals_label.catalog',
};

export async function requireCascade(store: Queryable, actor: string, permission: string, parent: string, kind: keyof typeof refusals) {
  const { rows: [row] } = await store.query<{ ok: boolean }>('SELECT unoa.may_create($1, $2, $3, $4) AS ok', [actor, permission, parent, kind]);
  ensure(row?.ok, 403, diagnostic.t(refusals[kind]));
}
