import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Key } from '@unoa/domain/i18n';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { pageSize, search, searchKinds, type Hit } from '@/lib/search/store';
import { speak } from '@/lib/i18n/locale';
import { Notice } from '@/lib/i18n/ui';
import { SearchField } from './field';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('search.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';

const kindKey = (kind: string) => ('search.kind.' + kind) as Key;

export default async function Recherche({ searchParams }: { searchParams: Promise<Search> }) {
  const { t, tn, moment } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value)
    .catch(() => null);
  if (!actor) redirect('/connexion?statut=expire');

  const query = await searchParams;
  const phrase = field(query.q);
  const asked = field(query.nature);
  const kinds = await searchKinds(settings);
  const nature = kinds.includes(asked) ? asked : '';
  const correlation = crypto.randomUUID();
  const results = await search(settings, actor, phrase, nature, correlation)
    .catch(() => ({ phrase, kind: nature || null, hits: [] as Hit[], tallies: [], total: 0, truncated: false }));

  const link = (kind: string) => {
    const url = new URLSearchParams();
    if (phrase) url.set('q', phrase);
    if (kind) url.set('nature', kind);
    return '/recherche?' + url.toString();
  };

  return (
    <main id="contenu" className="studio">
      <section className="studio-heading">
        <h1>{t('search.title')}</h1>
        <p>{t('search.lead')}</p>
      </section>
      <Notice t={t} error={field(query.error)} message={field(query.message)} />

      <section className="studio-panel">
        <SearchField action="/recherche" phrase={phrase} nature={nature}
          words={{ label: t('search.label'), placeholder: t('search.placeholder'), submit: t('search.submit') }} />

        {results.tallies.length > 0 && (
          <nav className="search-kinds" aria-label={t('search.filter')}>
            <a className={nature === '' ? 'pill active' : 'pill'} href={link('')}
              aria-current={nature === '' ? 'true' : undefined}>
              {t('search.all_kinds')} ({results.total})
            </a>
            {results.tallies.map(tally => (
              <a key={tally.kind} className={nature === tally.kind ? 'pill active' : 'pill'} href={link(tally.kind)}
                aria-current={nature === tally.kind ? 'true' : undefined}>
                {t(kindKey(tally.kind))} ({tally.total})
              </a>
            ))}
          </nav>
        )}
      </section>

      <section className="studio-panel" aria-live="polite">
        {phrase === '' ? <p>{t('search.prompt')}</p>
          : results.total === 0 ? (
            <>
              <p>{t('search.none', { phrase })}</p>
              <p className="studio-help">{t('search.none_hint')}</p>
            </>
          ) : (
            <>
              <h2>{tn('search.results', results.total, { total: results.total, phrase })}</h2>
              {results.truncated && <p className="studio-notice" role="note">{t('search.truncated', { shown: pageSize })}</p>}
              <ul className="search-hits">
                {results.hits.map(hit => (
                  <li key={hit.kind + hit.entity_id}>
                    <a href={hit.href}>
                      <span className="hit-kind">{t(kindKey(hit.kind))}</span>
                      <strong className="hit-title">{hit.title}</strong>
                      {hit.subtitle && <span className="hit-subtitle">{hit.subtitle}</span>}
                      <span className="hit-scope">{t('search.in_scope', { scope: hit.scope_label })}</span>
                      {hit.happened_at && <span className="hit-date">{moment(hit.happened_at)}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
      </section>
    </main>
  );
}
