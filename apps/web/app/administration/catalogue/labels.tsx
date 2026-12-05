import { Badge } from '../forms';
import { regulatoryLabels } from '@/lib/catalog/public';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export const stateLabels: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info' | 'danger']> = {
  draft: ['state.draft', 'warn'], review: ['state.review', 'info'], approved: ['state.approved_f', 'info'],
  published: ['state.published_f', 'ok'], retired: ['state.superseded_f', 'muted'],
};

export async function stateBadge(state: string) {
  const { t } = await speak();
  const known = stateLabels[state];
  return <Badge tone={known ? known[1] : 'muted'}>{known ? t(known[0]) : state}</Badge>;
}

const regulatoryTones: Record<string, 'ok' | 'warn' | 'muted' | 'info' | 'danger'> = {
  unverified: 'muted', preparation: 'warn', non_degree: 'info', conditional: 'warn',
  authorized: 'ok', suspended: 'danger', expired: 'danger',
};

export async function regulatoryBadge(status: string) {
  const { t } = await speak();
  const known = regulatoryLabels[status];
  return <Badge tone={regulatoryTones[status] ?? 'muted'}>{known ? t(known) : status}</Badge>;
}

export const requirementLabels: Record<string, Key> = {
  internship: 'common.internship', thesis: 'common.thesis', defense: 'common.defense', project: 'common.project', other: 'common.other',
};
