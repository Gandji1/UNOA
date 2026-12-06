import type { NextRequest } from 'next/server';
import { studioGet } from '@/lib/server/route';
import { search } from '@/lib/search/store';

const options = { path: '/api/v1/search', studio: '/recherche', denial: 'search.access', label: 'search' };

export async function GET(request: NextRequest) {
  return studioGet(request, ['query'], options, async ({ settings, actor, correlation }, query) =>
    search(settings, actor, query.get('q'), query.get('nature'), correlation));
}
