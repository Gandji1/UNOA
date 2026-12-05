import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { phdContexts, phdOverview } from '@/lib/doctorate/store';
import { ActionForm, Badge, Editor, Panel } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { DoctoralFile } from '../../doctorat/dossier';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('phd.school') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/doctorat';
const api = '/api/v1/phd/';
const states: Record<string, Key> = { submitted: 'state.under_examination', accepted: 'state.admitted', rejected: 'state.not_selected' };
const funding: Record<string, Key> = { none: 'phd.funding.none', validated: 'state.validated_lc', refused: 'state.refused_lc' };

export default async function DoctoratAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await phdOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('phd.school')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('phd.school')}</span>}</nav>;
  if (!data) {
    const scopes = await phdContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('phd.school')}</h1><p>{t('common.pick_institution')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_institution')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('phd.title')}</p><h1>{t('phd.school_of', { scope: data.scope.label })}</h1>
        <p>{t('phd.lead')}</p></section>
      {notice}
      <Panel title={t('phd.schools_labs')} id="ecoles">
        {data.schools.length === 0 ? <p>{t('phd.no_school')}</p> : data.schools.map(school => (
          <section key={school.id} className="studio-panel"><h3>{school.name}</h3><p className="muted">Direction : {school.director ?? '—'}</p>
            <ul>{data.labs.filter(lab => lab.school_id === school.id).map(lab => <li key={lab.id}>{lab.name} ({lab.code})</li>)}</ul>
            {can.manage && <ActionForm inline action={api + 'labs'} back={back} hidden={{ schoolId: school.id }} submit={t('phd.add_lab')}>
              <label>{t('common.code')}<input name="code" required maxLength={32} /></label><label>{t('phd.lab')}<input name="name" required maxLength={200} /></label></ActionForm>}
          </section>
        ))}
        {can.manage && <Editor summary={t('phd.new_school')}>
          <ActionForm action={api + 'schools'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('common.create')}>
            <label>{t('common.name')}<input name="name" required maxLength={200} /></label>
            <label>{t('role.director')}<select name="directorId"><option value="">—</option>{data.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          </ActionForm>
        </Editor>}
      </Panel>
      <Panel title={t('phd.applications')} id="candidatures">
        {data.applications.length === 0 ? <p>{t('empty.no_application')}</p> : data.applications.map(item => (
          <section key={item.id} className="studio-panel">
            <h3>{item.title} — {item.name} <Badge tone={item.state === 'accepted' ? 'ok' : item.state === 'rejected' ? 'danger' : 'info'}>{t(states[item.state])}</Badge></h3>
            <p className="muted">Directeur pressenti : {item.director}{item.funding ? ` · financement : ${item.funding} (${t(funding[item.funding_status])})` : ''}</p>
            <pre className="minutes">{item.dossier}</pre>
            {can.decide && item.state === 'submitted' && item.account_id !== actor && item.proposed_director_id !== actor && (
              <ActionForm action={api + 'decide'} back={back} hidden={{ applicationId: item.id }} submit={t('act.decide_on')}>
                <label>{t('phd.decision')}<select name="decision"><option value="accepted">{t('phd.admit')}</option><option value="rejected">{t('hire.reject')}</option></select></label>
                {item.funding && <label>{t('phd.funding')}<select name="fundingStatus"><option value="validated">{t('phd.validated')}</option><option value="refused">{t('state.refused_m')}</option></select></label>}
                <label>{t('phd.first_year')}<input name="academicYear" /></label>
                <label className="studio-check"><input type="checkbox" name="ethicsNeeded" /> {t('phd.ethics_needed')}</label>
                <label className="studio-wide">{t('phd.reason_required')}<textarea name="note" maxLength={2000} /></label>
              </ActionForm>
            )}
          </section>
        ))}
      </Panel>
      <Panel title={t('phd.candidates')} id="doctorants">
        {data.theses.length === 0 ? <p>{t('phd.no_candidate')}</p> : data.theses.map(item => (
          <div key={item.project.id}>
            <DoctoralFile item={item} back={back} actor={actor} manage={can.manage} authorize={can.authorize} ethics={can.ethics} />
            {can.manage && <ActionForm inline action={api + 'committee'} back={back} hidden={{ projectId: item.project.id }} submit={t('phd.add_to_committee')}>
              <label>{t('common.member')}<select name="accountId">{data.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label></ActionForm>}
          </div>
        ))}
      </Panel>
    </main>
  );
}
