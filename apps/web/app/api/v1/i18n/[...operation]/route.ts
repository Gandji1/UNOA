import type { NextRequest } from 'next/server';
import { Problem } from '@/lib/shared/validation';
import { studioGet, studioPost, type StudioOptions } from '@/lib/server/route';
import { languageAction, languageContexts, languageOverview } from '@/lib/i18n/store';

type RouteContext = { params: Promise<{ operation: string[] }> };
const options: StudioOptions = { path: '/api/v1/i18n', studio: '/administration/langues', denial: 'i18n.access', label: 'i18n' };
const actions = [
  'offer-language', 'default-language', 'withdraw-language', 'word', 'restore-word',
  'open-year', 'year-state', 'period', 'remove-period', 'non-working-day', 'remove-day',
];

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { operation } = await params;
  return studioGet(request, operation, options, async ({ settings, actor }, query) => {
    if (operation.join('/') !== 'scopes') return null;
    const scopeId = query.get('scopeId');
    return scopeId
      ? languageOverview(settings, actor, scopeId, query.get('langue') ?? '', query.get('q') ?? '')
      : { scopes: await languageContexts(settings, actor) };
  });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { operation } = await params;
  return studioPost(request, operation, options, async ({ settings, actor, correlation }, input) => {
    const [action] = operation;
    if (operation.length === 1 && actions.includes(action)) return languageAction(settings, actor, action, input, correlation);
    throw new Problem(404, 'Opération inconnue');
  });
}
