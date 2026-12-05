import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { scopeIdFormat } from '@/lib/iam/settings';
import { projectDetail, projectStates } from '@/lib/b2b/store';
import { ActionForm, Badge, Panel } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('common.project') };
}
export const dynamic = 'force-dynamic';

type Search = { id?: string; error?: string; message?: string };

export default async function Projet({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  if (!scopeIdFormat.test(search.id ?? '')) notFound();
  const data = await projectDetail(settings, actor, search.id!).catch(refusedAs(null));
  if (!data) return <main id="contenu" className="studio"><p className="card-note">Projet inaccessible : il est réservé à ses membres, à l’entreprise et aux responsables.</p></main>;
  const back = '/partenariats/projet?id=' + data.project.id;
  const party = data.supervisor ? 'academic' : data.owner ? 'company' : null;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/partenariats/mes">Mes partenariats</a> › <span aria-current="page">{data.project.title}</span></nav>
      <section className="studio-heading"><p className="eyebrow">Projet {data.project.confidential ? 'confidentiel' : ''}</p><h1>{data.project.title}</h1>
        <p><Badge tone="info">{projectStates[data.project.state]}</Badge> · Équipe : {data.members.map(item => item.name).join(', ') || 'à composer'}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title="Cahier des charges" id="cahier"><p style={{ whiteSpace: 'pre-wrap' }}>{data.brief}</p>
        {data.supervisor && data.project.state === 'open' && <ActionForm inline action="/api/v1/b2b/project-start" back={back} hidden={{ projectId: data.project.id }} submit="Démarrer le projet" />}
        {data.supervisor && <ActionForm inline action="/api/v1/b2b/project-members" back={back} hidden={{ projectId: data.project.id }} submit="Ajouter à l’équipe"><input name="login" required placeholder="Identifiant de l’étudiant" aria-label="Identifiant de l’étudiant" /></ActionForm>}
      </Panel>
      <Panel title="Livrables" id="livrables">
        {data.deliverables.length === 0 ? <p>Aucun livrable.</p> : <ul>{data.deliverables.map((item, index) => <li key={index}><strong>{item.title}</strong> — {item.summary}{item.url && <> · <a href={item.url} rel="noopener noreferrer">lien</a></>} <span className="muted">({item.author})</span></li>)}</ul>}
        {data.member && data.project.state !== 'evaluated' && (
          <ActionForm action="/api/v1/b2b/deliverables" back={back} hidden={{ projectId: data.project.id }} submit={t('act.deposit')}>
            <label>{t('common.name_of')}<input name="title" required maxLength={300} /></label>
            <label>{t('common.link')}<input name="url" type="url" placeholder="https://" /></label>
            <label className="studio-wide">{t('common.summary')}<textarea name="summary" required rows={3} maxLength={8000} /></label>
          </ActionForm>
        )}
      </Panel>
      <Panel title="Évaluations" id="evaluations">
        {data.reviews.length === 0 ? <p>{t('empty.none')}</p> : <ul>{data.reviews.map(item => <li key={item.party}>{item.party === 'company' ? t('common.company') : t('role.supervisor')} : {item.rating}/5{item.comment ? ' — ' + item.comment : ''}</li>)}</ul>}
        {party && data.project.state === 'delivered' && !data.reviews.some(item => item.party === party) && (
          <ActionForm inline action="/api/v1/b2b/project-review" back={back} hidden={{ projectId: data.project.id }} submit="Évaluer">
            <label>Note sur 5<select name="rating">{[5, 4, 3, 2, 1].map(value => <option key={value}>{value}</option>)}</select></label>
            <label>{t('common.comment')}<input name="comment" maxLength={4000} /></label>
          </ActionForm>
        )}
      </Panel>
    </main>
  );
}
