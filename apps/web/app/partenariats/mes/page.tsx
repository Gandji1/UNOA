import type { Metadata } from 'next';
import { myPartnerships, projectStates } from '@/lib/b2b/store';
import { money } from '@/lib/finance/store';
import { ActionForm, Badge, Panel } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Mes partenariats' };
export const dynamic = 'force-dynamic';

export default async function Mes({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await myPartnerships(settings, actor);
  const back = '/partenariats/mes';
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">Mes partenariats</span></nav>
      <section className="studio-heading"><p className="eyebrow">Partenariats</p><h1>Mes partenariats</h1><p>Formations offertes par votre employeur, projets avec des entreprises, bourses et forums.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title="Formations offertes par mon employeur" id="formations">
        {data.participations.length === 0 ? <p>{t('empty.none')}</p> : data.participations.map(item => (
          <p key={item.id}><strong>{item.title}</strong> — {item.company}{item.session ? ' · ' + item.session : ''}{' '}
            {item.accepted_at ? <Badge tone="ok">Acceptée : votre entreprise voit votre avancement</Badge> : item.declined_at ? <Badge tone="muted">{t('state.refused_f')}</Badge> : (
              <>
                <ActionForm inline action="/api/v1/b2b/participant-answer" back={back} hidden={{ participantId: item.id, accept: 'on' }} submit="Accepter (mon entreprise suivra mon avancement)" />
                <ActionForm inline action="/api/v1/b2b/participant-answer" back={back} hidden={{ participantId: item.id }} submit={t('act.refuse')} />
              </>
            )}</p>
        ))}
      </Panel>
      <Panel title="Projets avec des entreprises" id="projets">
        {data.projects.length === 0 ? <p>{t('empty.no_project')}</p> : <ul>{data.projects.map(item => <li key={item.id}><a href={'/partenariats/projet?id=' + item.id}>{item.title}</a> — {item.company} · {item.role} · {projectStates[item.state]}</li>)}</ul>}
      </Panel>
      <Panel title="Bourses et parrainages" id="bourses">
        {data.awards.length === 0 ? <p>Aucune attribution.</p> : <ul>{data.awards.map((item, index) => <li key={index}>{item.title} ({item.company}) : {money(item.amount_minor, item.currency)}{item.state === 'interrupted' ? ' — financement interrompu' : ''}</li>)}</ul>}
      </Panel>
      <Panel title="Forums" id="forums">
        {data.events.length === 0 ? <p>Aucune inscription. <a href="/forums">Voir les forums</a></p> : <ul>{data.events.map(item => <li key={item.id}><a href="/forums">{item.title}</a></li>)}</ul>}
      </Panel>
    </main>
  );
}
