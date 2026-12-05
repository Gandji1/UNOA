import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { applicationDetail, applicationStates, documentKinds, kindLabels, levelLabels, recruitingSpace, sharedProfile } from '@/lib/careers/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('rec.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const api = '/api/v1/car/';
const path = '/entreprise/recrutement';
const offerStates: Record<string, Key> = { draft: 'state.draft', review: 'offer.under_review', published: 'state.published_f', suspended: 'state.suspended_f', closed: 'state.closed_f' };
const next: Record<string, [string, Key][]> = { submitted: [['shortlisted', 'hire.shortlist'], ['rejected', 'hire.reject']], shortlisted: [['rejected', 'hire.reject']], interview: [['offer', 'hire.make_offer'], ['rejected', 'hire.reject']] };
const when = (value: string | Date) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
type Snapshot = { name?: string | null; profile?: { headline?: string | null; summary?: string | null } | null; skills?: { label: string; level: string; evidence: string }[];
  declared?: { label: string; level: string }[]; portfolio?: { title: string; kind: string; status: string }[]; retire?: boolean };

export default async function Recrutement({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const crumbs = (label?: string) => <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/entreprise">{t('cpar.eyebrow')}</a> › {label ? <><a href={path}>{t('rec.title')}</a> › <span aria-current="page">{label}</span></> : <span aria-current="page">{t('rec.title')}</span>}</nav>;
  const applicationId = field(search.application);
  if (scopeIdFormat.test(applicationId)) {
    const data = await applicationDetail(settings, actor, applicationId).catch(refusedAs(null));
    if (data && !data.own) {
      const snapshot = (data.snapshot ?? {}) as Snapshot;
      const back = `${path}?application=${applicationId}`;
      return (
        <main id="contenu" className="studio">{crumbs(data.application.title)}
          <section className="studio-heading"><p className="eyebrow">{t('rec.application')}</p><h1>{snapshot.name ?? t('rec.withdrawn')}</h1>
            <p>{data.application.title} · <Badge tone="info">{applicationStates[data.application.state]}</Badge> · reçue le {data.submitted_at && when(data.submitted_at)}</p></section>
          {notice}
          <p className="muted">Consultation enregistrée et visible par le candidat. Instantané figé à l’envoi (empreinte {data.snapshot_sha256?.slice(0, 12)}…).</p>
          {snapshot.retire ? <p>{t('rec.withdrawn_help')}</p> : (
            <Panel title={t('rec.profile_snapshot')} id="profil">
              {snapshot.profile?.headline && <p><strong>{snapshot.profile.headline}</strong></p>}
              {snapshot.profile?.summary && <p>{snapshot.profile.summary}</p>}
              {snapshot.skills && snapshot.skills.length > 0 && <ul>{snapshot.skills.map(skill => <li key={skill.label}>{skill.label} — {levelLabels[skill.level]} <span className="muted">({skill.evidence})</span></li>)}</ul>}
              {snapshot.declared && snapshot.declared.length > 0 && <p className="muted">Déclarées, non vérifiées : {snapshot.declared.map(skill => skill.label).join(', ')}</p>}
              {snapshot.portfolio && snapshot.portfolio.length > 0 && <ul>{snapshot.portfolio.map(item => <li key={item.title}>{item.title} ({item.status})</li>)}</ul>}
              {data.letter && <><h3>{t('rec.letter')}</h3><p style={{ whiteSpace: 'pre-wrap' }}>{data.letter}</p></>}
              <p>{data.cv_version_id && <a href={api + 'cvs/' + data.cv_version_id}>{t('rec.cv_pdf')}</a>} {data.documents.map(doc => <span key={doc.id}> · {doc.purged ? documentKinds[doc.kind] + t('rec.erased_suffix') : <a href={api + 'documents/' + doc.id}>{documentKinds[doc.kind]}</a>}</span>)}</p>
            </Panel>
          )}
          <Panel title={t('rec.follow_up')} id="suivi">
            <ul>{data.events.map((event, index) => <li key={index}>{applicationStates[event.state]} — {when(event.created_at)}{event.note ? ' · ' + event.note : ''}</li>)}</ul>
            {(next[data.application.state] ?? []).map(([state, label]) => <ActionForm key={state} inline action={api + 'application-status'} back={back} hidden={{ applicationId, state }} submit={label} />)}
            {data.interviews.map(interview => <p key={interview.id}>Entretien le {when(interview.starts_at)} ({interview.duration_minutes} min) · {interview.state === 'proposed' ? t('rec.proposed') : interview.state === 'confirmed' ? t('rec.confirmed_by_applicant') : t('rec.cancelled')}
              {interview.state !== 'cancelled' && <ActionForm inline action={api + 'cancel-interview'} back={back} hidden={{ interviewId: interview.id }} submit={t('common.cancel')}><input name="reason" required placeholder={t('common.reason')} aria-label={t('common.reason')} /></ActionForm>}</p>)}
            {['shortlisted', 'interview'].includes(data.application.state) && (
              <Editor summary={t('rec.propose_interview')}>
                <ActionForm action={api + 'interviews'} back={back} hidden={{ applicationId }} submit={t('act.propose')}>
                  <label>{t('common.datetime_utc')}<input type="datetime-local" name="startsAt" required /></label>
                  <label>{t('common.duration_minutes')}<input name="durationMinutes" defaultValue="45" inputMode="numeric" /></label>
                  <label>{t('common.modality')}<select name="mode"><option value="online">{t('state.online')}</option><option value="onsite">{t('state.on_site')}</option><option value="phone">{t('common.phone')}</option></select></label>
                  <label className="studio-wide">{t('rec.place_or_link')}<input name="place" maxLength={500} /></label>
                </ActionForm>
              </Editor>
            )}
          </Panel>
        </main>
      );
    }
  }
  const profileId = field(search.profile); const companyParam = field(search.company);
  if (scopeIdFormat.test(profileId) && scopeIdFormat.test(companyParam)) {
    const shared = await sharedProfile(settings, actor, profileId, companyParam).catch(refusedAs(null));
    if (shared) return (
      <main id="contenu" className="studio">{crumbs(shared.name ?? t('common.profile'))}
        <section className="studio-heading"><p className="eyebrow">{t('rec.profile_shared')}</p><h1>{shared.name}</h1>{shared.profile?.headline && <p>{shared.profile.headline}</p>}</section>
        <p className="muted">{t('rec.reading_recorded')}</p>
        <Panel title={t('rec.skills')} id="competences"><ul>{shared.skills.map(skill => <li key={skill.competency_id}>{skill.label} — {levelLabels[skill.level]} <span className="muted">({skill.evidence})</span></li>)}</ul>
          {shared.declared.length > 0 && <p className="muted">Déclarées, non vérifiées : {shared.declared.map(skill => skill.label).join(', ')}</p>}</Panel>
        {shared.portfolio.length > 0 && <Panel title={t('rec.shared_record')} id="parcours"><ul>{shared.portfolio.map(item => <li key={item.id}>{item.title}{item.organisation ? ', ' + item.organisation : ''} ({item.status})</li>)}</ul></Panel>}
      </main>
    );
  }
  const data = await recruitingSpace(settings, actor);
  return (
    <main id="contenu" className="studio">{crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.company')}</p><h1>{t('rec.title')}</h1><p>{t('rec.lead')}</p></section>
      {notice}
      {data.companies.length === 0 && <p className="card-note">{t('rec.reserved')}</p>}
      {data.companies.map(company => (
        <section key={company.id} className="studio-panel" aria-labelledby={'r-' + company.id}>
          <h2 id={'r-' + company.id}>{company.name}</h2>
          {company.state === 'approved' && (
            <Editor summary={t('rec.publish_offer')}>
              <ActionForm action={api + 'opportunities'} back={path} hidden={{ companyId: company.id }} submit={t('common.publish')}>
                <label>{t('common.nature')}<select name="kind">{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
                <label className="studio-wide">{t('common.description')}<textarea name="description" required rows={6} maxLength={10000} /></label>
                <label className="studio-wide">{t('rec.criteria')}<textarea name="criteria" rows={3} maxLength={4000} /></label>
                <label>{t('scope.level.territory')}<input name="country" required defaultValue={company.country} maxLength={100} /></label>
                <label>{t('common.city')}<input name="city" maxLength={200} /></label>
                <label className="studio-check"><input type="checkbox" name="remote" /> {t('rec.remote_possible')}</label>
                <label>Langues (fr, en…)<input name="languages" /></label>
                <label>{t('rec.planned_start')}<input type="date" name="startsOn" /></label>
                <label>{t('rec.closes_at')}<input type="datetime-local" name="closesAt" required /></label>
                <fieldset className="studio-wide"><legend>{t('rec.required_documents')}</legend>{Object.entries(documentKinds).map(([value, label]) => <label key={value} className="studio-check"><input type="checkbox" name="requiredDocuments" value={value} defaultChecked={value === 'cv'} /> {label}</label>)}</fieldset>
                {data.competencies.length > 0 && <label className="studio-wide">{t('rec.wanted_skills')}<select name="competencies" multiple size={6}>{data.competencies.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
              </ActionForm>
            </Editor>
          )}
          {company.offers.length === 0 ? <p>{t('empty.no_offer')}</p> : company.offers.map(offer => (
            <div key={offer.id} className="studio-panel">
              <h3><a href={'/offres?id=' + offer.id}>{offer.title}</a> <Badge tone={offer.state === 'published' ? 'ok' : offer.state === 'review' ? 'warn' : 'muted'}>{t(offerStates[offer.state])}</Badge></h3>
              {offer.risk_flags.length > 0 && <p className="muted">Points vérifiés par l’établissement : {offer.risk_flags.join(', ')}</p>}
              {offer.moderation_note && <p className="muted">Observation : {offer.moderation_note}</p>}
              {offer.applications.length === 0 ? <p>{t('empty.no_application')}</p> : (
                <Table label={t('rec.applications')} head={[t('role.candidate'), t('rec.received_on'), t('common.status')]}>
                  {offer.applications.map(item => <tr key={item.id}><td>{item.name ? <a href={`${path}?application=${item.id}`}>{item.name}</a> : t('rec.withdrawn')}</td><td>{when(item.submitted_at)}</td><td>{applicationStates[item.state]}</td></tr>)}
                </Table>
              )}
              {offer.state !== 'closed' && <ActionForm inline action={api + 'opportunity-close'} back={path} hidden={{ opportunityId: offer.id }} submit={t('rec.close_offer')} confirm={t('rec.close_warning')} />}
            </div>
          ))}
          {company.consents.length > 0 && <><h3>{t('rec.shared_profiles')}</h3><ul>{company.consents.map(item => <li key={item.account_id}><a href={`${path}?profile=${item.account_id}&company=${company.id}`}>{item.name}</a></li>)}</ul></>}
        </section>
      ))}
    </main>
  );
}
