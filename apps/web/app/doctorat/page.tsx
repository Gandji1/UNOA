import type { Metadata } from 'next';
import { doctoralSpace } from '@/lib/doctorate/store';
import { ActionForm, Badge, Panel } from '../administration/forms';
import { learner } from '../apprendre/session';
import { DoctoralFile } from './dossier';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('phd.title') };
}
export const dynamic = 'force-dynamic';

const states: Record<string, Key> = { submitted: 'state.under_examination', accepted: 'state.admitted', rejected: 'state.not_selected' };

export default async function Doctorat({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await doctoralSpace(settings, actor);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('phd.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('common.research')}</p><h1>{t('phd.title')}</h1>
        <p>{t('mphd.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {data.theses.length > 0 && <Panel title={t('mphd.my_theses')} id="theses">{data.theses.map(item => <DoctoralFile key={item.project.id} item={item} back="/doctorat" actor={actor} />)}</Panel>}
      <Panel title={t('mphd.my_applications')} id="candidatures">
        {data.applications.length === 0 ? <p>{t('empty.no_application')}</p> : <ul>{data.applications.map(item => <li key={item.id}>{item.title} — {item.school} <Badge tone={item.state === 'accepted' ? 'ok' : item.state === 'rejected' ? 'danger' : 'info'}>{t(states[item.state])}</Badge>{item.decision_note ? ` ${item.decision_note}` : ''}</li>)}</ul>}
        {data.labs.length > 0 && (
          <ActionForm action="/api/v1/phd/apply" back="/doctorat" submit={t('mphd.file_application')}>
            <label>{t('mphd.host_lab')}<select name="labId">{data.labs.map(lab => <option key={lab.id} value={lab.id}>{lab.name} — {lab.school}</option>)}</select></label>
            <label>{t('mphd.intended_supervisor')}<select name="proposedDirectorId">{data.directors.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
            <label className="studio-wide">{t('mphd.project_title')}<input name="title" required maxLength={300} /></label>
            <label className="studio-wide">{t('mphd.academic_file')}<textarea name="dossier" required rows={6} maxLength={20000} /></label>
            <label className="studio-wide">{t('mphd.funding_optional')}<input name="funding" maxLength={2000} /></label>
          </ActionForm>
        )}
      </Panel>
    </main>
  );
}
