import type { Metadata } from 'next';
import { myApplications } from '@/lib/admissions/store';
import { Badge } from '../administration/forms';
import { learner } from '../apprendre/session';
import { applicationStates, decisionLabels } from './labels';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cand.mine') };
}
export const dynamic = 'force-dynamic';

export default async function Candidatures({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const items = await myApplications(settings, actor);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('cand.mine')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('cand.eyebrow')}</p><h1>{t('cand.mine')}</h1>
        <p>{t('cand.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {items.length === 0 ? <p className="card-note">{t('cand.none')} <a href="/formations">catalogue</a>.</p> : (
        <ul className="program-grid">
          {items.map(item => (
            <li key={item.id} className="program-card">
              <p className="eyebrow">{item.label}</p>
              <h2><a href={`/candidature/${item.id}`}>{item.program_title}</a></h2>
              <p><Badge tone={applicationStates[item.state][1]}>{t(applicationStates[item.state][0])}</Badge>
                {item.decision && <Badge tone="info">{t(decisionLabels[item.decision])}</Badge>}</p>
              <p className="muted">{item.receipt ? t('cand.receipt_prefix') + item.receipt : t('cand.closes_on') + moment(item.closes_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
