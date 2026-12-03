import type { NextRequest } from 'next/server';
import { Problem } from '@/lib/shared/validation';
import { studioGet, studioPost } from '@/lib/server/route';
import { b2bAction, b2bContexts, b2bOverview, companyPartnerships, myPartnerships, projectDetail } from '@/lib/b2b/store';

type RouteContext = { params: Promise<{ operation: string[] }> };
const options = { path: '/api/v1/b2b', studio: '/administration/partenariats', denial: 'b2b.access', label: 'b2b', returns: ['/entreprise', '/partenariats', '/forums'], repeated: ['opportunities'] };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { operation } = await params;
  return studioGet(request, operation, options, async ({ settings, actor }, query) => {
    const [resource, id] = operation;
    if (operation.length === 1) {
      if (resource === 'me') return myPartnerships(settings, actor);
      if (resource === 'company') return companyPartnerships(settings, actor);
      if (resource === 'scopes') {
        const scopeId = query.get('scopeId');
        return scopeId ? b2bOverview(settings, actor, scopeId) : { scopes: await b2bContexts(settings, actor) };
      }
    }
    if (operation.length === 2 && resource === 'projects') return projectDetail(settings, actor, id);
    return null;
  });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { operation } = await params;
  return studioPost(request, operation, options, async ({ settings, actor, correlation }, input) => {
    if (operation.length !== 1) throw new Problem(404, 'Opération inconnue');
    return b2bAction(settings, actor, operation[0], input, correlation);
  });
}
