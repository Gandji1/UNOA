import type { Metadata } from 'next';
import { myPartnerships, projectStates } from '@/lib/b2b/store';
import { money } from '@/lib/finance/store';
import { ActionForm, Badge, Panel } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('mpar.title') };
}
export const dynamic = 'force-dynamic';

export default async function Mes({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await myPartnerships(settings, actor);
  const back = '/partenariats/mes';
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('mpar.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('par.title')}</p><h1>{t('mpar.title')}</h1><p>{t('mpar.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title={t('mpar.employer_courses')} id="formations">
        {data.participations.length === 0 ? <p>{t('empty.none')}</p> : data.participations.map(item => (
          <p key={item.id}><strong>{item.title}</strong> — {item.company}{item.session ? ' · ' + item.session : ''}{' '}
            {item.accepted_at ? <Badge tone="ok">{t('mpar.accepted')}</Badge> : item.declined_at ? <Badge tone="muted">{t('state.refused_f')}</Badge> : (
              <>
                <ActionForm inline action="/api/v1/b2b/participant-answer" back={back} hidden={{ participantId: item.id, accept: 'on' }} submit={t('mpar.accept')} />
                <ActionForm inline action="/api/v1/b2b/participant-answer" back={back} hidden={{ participantId: item.id }} submit={t('act.refuse')} />
              </>
            )}</p>
        ))}
      </Panel>
      <Panel title={t('mpar.projects')} id="projets">
        {data.projects.length === 0 ? <p>{t('empty.no_project')}</p> : <ul>{data.projects.map(item => <li key={item.id}><a href={'/partenariats/projet?id=' + item.id}>{item.title}</a> — {item.company} · {item.role} · {t(projectStates[item.state])}</li>)}</ul>}
      </Panel>
      <Panel title={t('mpar.scholarships')} id="bourses">
        {data.awards.length === 0 ? <p>{t('mpar.no_award')}</p> : <ul>{data.awards.map((item, index) => <li key={index}>{item.title} ({item.company}) : {money(item.amount_minor, item.currency)}{item.state === 'interrupted' ? ' — financement interrompu' : ''}</li>)}</ul>}
      </Panel>
      <Panel title={t('mpar.fairs')} id="forums">
        {data.events.length === 0 ? <p>{t('mcpd.no_enrolment')} <a href="/forums">{t('mpar.see_fairs')}</a></p> : <ul>{data.events.map(item => <li key={item.id}><a href="/forums">{item.title}</a></li>)}</ul>}
      </Panel>
    </main>
  );
}
