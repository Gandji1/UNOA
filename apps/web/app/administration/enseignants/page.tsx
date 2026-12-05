import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { functionLabels, functions, teaContexts, teacherApplicationDetails, teaOverview } from '@/lib/teachers/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('staff.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/enseignants';
const api = '/api/v1/tea/';
const states: Record<string, Key> = { submitted: 'state.filed_f', review: 'state.under_expertise', decided: 'state.decided_f', withdrawn: 'state.withdrawn_f' };
const documentLabels: Record<string, Key> = { diploma: 'doc.diploma', cv: 'doc.cv', reference: 'common.reference', publication: 'common.publication' };
const reviewLabels: Record<string, Key> = { scientific: 'hire.scientific', pedagogical: 'hire.pedagogical', interview: 'hire.interview' };
const contractStates: Record<string, [Key, 'ok' | 'warn' | 'muted']> = { draft: ['state.to_sign', 'warn'], signed: ['state.signed_m', 'ok'], suspended: ['state.suspended_m', 'muted'], ended: ['state.ended_m', 'muted'] };

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Enseignants({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const denied = <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('staff.title')}</h1>{notice}<p>{t('common.item_unreachable')}</p></section></main>;
  const crumbs = (...parts: [string, string?][]) => <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <a href={path}>{t('staff.title')}</a>
    {parts.map(([label, href], index) => <span key={index}> › {href ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}</span>)}</nav>;

  const applicationId = field(search.candidature);
  if (scopeIdFormat.test(applicationId)) {
    const data = await teacherApplicationDetails(settings, actor, applicationId).catch(refused);
    if (!data || data.own) return denied;
    const { application, rights } = data;
    const back = `${path}?candidature=${application.id}`;
    const profile = data.profile as Record<string, string | null> | null;
    const open = ['submitted', 'review'].includes(application.state);
    const hidden = { applicationId: application.id };
    return (
      <main id="contenu" className="studio">
        {crumbs([application.course_title])}
        <section className="studio-heading"><p className="eyebrow">{application.opening_title ?? t('staff.unsolicited')}</p><h1>{application.name ?? t('role.candidate')}</h1>
          <p>{t(states[application.state])}{application.decision && <Badge tone={application.decision === 'accepted' ? 'ok' : 'danger'}>{application.decision === 'accepted' ? t('staff.shortlisted') : t('state.not_selected')}</Badge>}
            {application.decision_reason && <span className="muted"> {application.decision_reason}</span>}</p></section>
        {notice}
        <Panel title={t('staff.profile')} id="proposition">
          <section className="facts"><div><span>{t('staff.discipline')}</span><strong>{profile?.discipline ?? '—'}</strong></div><div><span>{t('common.title')}</span><strong>{profile?.title ?? '—'}</strong></div>
            <div><span>{t('staff.proposed_course')}</span><strong>{application.course_title}</strong></div><div><span>{t('staff.availability')}</span><strong>{profile?.availability ?? '—'}</strong></div></section>
          <h3>{t('studio.syllabus')}</h3><pre className="minutes">{application.syllabus}</pre>
          <h3>{t('staff.teaching_proposal')}</h3><pre className="minutes">{application.pedagogy}</pre>
          {profile?.publications && <><h3>{t('staff.publications')}</h3><pre className="minutes">{profile.publications}</pre></>}
        </Panel>
        <Panel title={t('staff.documents')} id="pieces">
          <Table label={t('common.pieces')} head={[t('common.piece'), t('common.file'), t('staff.check'), '']}>
            {data.documents.map(item => <tr key={item.id}><td>{t(documentLabels[item.kind])}</td><td><a href={`${api}documents/${item.id}`}>{item.filename}</a></td>
              <td>{item.state === 'verified' ? <Badge tone="ok">{t('state.verified_f')}</Badge> : item.state === 'deposited' ? <Badge tone="info">{t('staff.to_check')}</Badge>
                : <Badge tone="danger">{item.state === 'falsified' ? t('staff.forged') : t('state.rejected_f')}</Badge>}{item.note && <span className="muted"> {item.note}</span>}</td>
              <td>{rights?.verify && item.state === 'deposited' && (
                <ActionForm inline action={api + 'verify'} back={back} hidden={{ ...hidden, documentId: item.id }} submit={t('common.save')}>
                  <select name="state" aria-label={t('staff.check')}><option value="verified">{t('state.verified_f')}</option><option value="rejected">{t('state.rejected_f')}</option><option value="falsified">{t('staff.forged')}</option></select>
                  <input name="note" maxLength={500} placeholder={t('common.observation')} aria-label={t('common.observation')} />
                </ActionForm>
              )}</td></tr>)}
          </Table>
        </Panel>
        <Panel title={t('staff.opinions')} id="expertises">
          {data.reviews.length === 0 ? <p>{t('empty.no_opinion')}</p> : <ul>{data.reviews.map((item, index) => <li key={index}><strong>{t(reviewLabels[item.kind])}</strong> — {item.recommendation} — {item.note}
            <span className="muted"> · {item.reviewer}{item.scheduled_at ? ' · ' + moment(item.scheduled_at) : ''}</span></li>)}</ul>}
          {rights?.review && open && (
            <Editor summary={t('staff.give_opinion')}>
              <ActionForm action={api + 'review'} back={back} hidden={hidden} submit={t('staff.save_opinion')} confirm={t('staff.two_experts')}>
                <label>{t('common.nature')}<select name="kind">{Object.entries(reviewLabels).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
                <label>{t('staff.opinion')}<select name="recommendation"><option value="favourable">{t('state.favourable')}</option><option value="reserved">{t('state.reserved')}</option><option value="unfavourable">{t('state.unfavourable')}</option></select></label>
                <label>{t('staff.interview_date')}<input name="scheduledAt" type="datetime-local" /></label>
                <label className="studio-wide">{t('staff.reasoned_opinion')}<textarea name="note" required maxLength={4000} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
        {rights?.decide && application.state === 'review' && (
          <Panel title={t('staff.collegial_decision')} id="decision">
            <ActionForm action={api + 'decide'} back={back} hidden={hidden} submit={t('act.decide_on')} confirm={t('staff.decision_help')}>
              <label>{t('staff.decision')}<select name="decision"><option value="accepted">{t('staff.recruit')}</option><option value="rejected">{t('hire.reject')}</option></select></label>
              <label className="studio-wide">{t('common.reason')}<textarea name="reason" required maxLength={2000} /></label>
            </ActionForm>
          </Panel>
        )}
        {rights?.manage && application.decision === 'accepted' && (
          <Panel title={t('staff.contract')} id="contrat">
            <ActionForm action={api + 'contracts'} back={`${path}?scope=${application.scope_id}`} hidden={hidden} submit={t('staff.prepare_contract')}>
              <label>{t('common.office')}<select name="function">{functions.map(item => <option key={item} value={item}>{t(functionLabels[item])}</option>)}</select></label>
              <label>{t('common.start')}<input name="startsOn" type="date" required /></label><label>{t('common.end')}<input name="endsOn" type="date" required /></label>
              <label>{t('staff.volume_hours')}<input name="hours" type="number" min={1} step="0.5" required /></label>
              <label>{t('staff.hourly_rate')}<input name="hourlyRate" type="number" min={0} step="0.01" required /></label>
              <label>{t('common.currency')}<input name="currency" required maxLength={3} pattern="[A-Z]{3}" /></label>
              <label className="studio-wide">{t('staff.clauses')}<textarea name="terms" maxLength={6000} /></label>
            </ActionForm>
          </Panel>
        )}
      </main>
    );
  }

  const scopeId = field(search.scope);
  if (scopeIdFormat.test(scopeId)) {
    const data = await teaOverview(settings, actor, scopeId).catch(refused);
    if (!data) return denied;
    const back = `${path}?scope=${scopeId}`;
    return (
      <main id="contenu" className="studio">
        {crumbs([data.scope.label])}
        <section className="studio-heading"><p className="eyebrow">{t('staff.title')}</p><h1>{data.scope.label}</h1>
          <p>{t('staff.lead')}</p></section>
        {notice}
        <Panel title={t('staff.calls')} id="appels">
          {data.openings.length === 0 ? <p>{t('staff.no_call')}</p> : (
            <Table label={t('staff.calls_short')} head={[t('staff.call'), t('staff.discipline'), t('common.level'), t('common.closing'), t('staff.applications'), '']}>
              {data.openings.map(item => <tr key={item.id}><td>{item.title}</td><td>{item.discipline}</td><td>{item.level}</td><td>{moment(item.closes_at)}</td><td>{item.applications}</td>
                <td>{data.rights.manage && item.state === 'open' && <ActionForm inline action={api + 'close-opening'} back={back} hidden={{ openingId: item.id }} submit={t('act.close_item')} />}</td></tr>)}
            </Table>
          )}
          {data.rights.manage && (
            <Editor summary={t('staff.publish_call')}>
              <ActionForm action={api + 'openings'} back={back} hidden={{ scopeId }} submit={t('common.publish')}>
                <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} /></label>
                <label>{t('staff.discipline')}<input name="discipline" required maxLength={200} /></label>
                <label>{t('common.level')}<input name="level" required maxLength={120} placeholder="ex. Licence 2" /></label>
                <label>{t('staff.region_optional')}<input name="region" maxLength={120} /></label>
                <label>{t('common.closing_utc')}<input name="closesAt" type="datetime-local" required /></label>
                <label className="studio-wide">{t('common.description')}<textarea name="description" required maxLength={6000} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
        <Panel title={t('staff.applications')} id="candidatures">
          {data.applications.length === 0 ? <p>{t('staff.no_application')}</p> : (
            <Table label={t('staff.applications')} head={[t('role.candidate'), t('staff.proposed_course'), t('staff.call'), t('common.state')]}>
              {data.applications.map(item => <tr key={item.id}><td><a href={`${path}?candidature=${item.id}`}>{item.name ?? '—'}</a></td><td>{item.course_title}</td>
                <td>{item.opening_title ?? t('staff.unsolicited_short')}</td><td>{t(states[item.state]) ?? item.state}{item.decision && ` · ${item.decision === 'accepted' ? t('staff.shortlisted_m') : t('staff.not_shortlisted_m')}`}</td></tr>)}
            </Table>
          )}
        </Panel>
        <Panel title={t('staff.contracts_assignments')} id="contrats" actions={data.rights.manage ? <a href={`${api}remuneration?scopeId=${scopeId}`}>{t('staff.export_pay')}</a> : undefined}>
          {data.contracts.length === 0 ? <p>{t('empty.no_contract')}</p> : (
            <Table label={t('staff.contracts')} head={[t('staff.teacher'), t('common.office'), t('common.period'), t('staff.hours_assigned'), t('common.amount'), t('common.state'), '']}>
              {data.contracts.map(item => {
                const hidden = { contractId: item.id };
                return (
                  <tr key={item.id}><td>{item.name ?? '—'}</td><td>{t(functionLabels[item.function])}</td><td>{item.starts_on} → {item.ends_on}</td>
                    <td>{Number(item.hours)} ({Number(item.assigned_hours)})</td><td>{(Number(item.hours) * Number(item.hourly_rate)).toFixed(2)} {item.currency}</td>
                    <td><Badge tone={contractStates[item.state][1]}>{t(contractStates[item.state][0])}</Badge>
                      {item.state === 'draft' && <p className="muted">{t('staff.signature_state', { teacher: item.teacher_signed_at ? t('staff.signed_lc') : t('common.awaiting'), institution: item.institution_signed_at ? t('staff.signed_lc') : t('common.awaiting') })}</p>}</td>
                    <td><div className="studio-actions">
                      {data.rights.decide && item.state === 'draft' && !item.institution_signed_at && <ActionForm inline action={api + 'sign'} back={back} hidden={hidden} submit={t('staff.sign_for_institution')} />}
                      {data.rights.manage && item.state === 'signed' && data.offerings.length > 0 && (
                        <ActionForm inline action={api + 'assign'} back={back} hidden={hidden} submit={t('staff.assign')}>
                          <select name="offeringId" aria-label={t('staff.course_offering')}>{data.offerings.map(offering => <option key={offering.id} value={offering.id}>{offering.title} · {offering.label}</option>)}</select>
                          <select name="function" defaultValue={item.function} aria-label={t('common.office')}>{functions.map(fn => <option key={fn} value={fn}>{t(functionLabels[fn])}</option>)}</select>
                          <input name="hours" type="number" min={1} step="0.5" required placeholder={t('staff.hours')} aria-label={t('staff.hours')} />
                        </ActionForm>
                      )}
                      {data.rights.manage && item.state === 'signed' && <ActionForm inline action={api + 'suspend'} back={back} hidden={hidden} submit={t('act.suspend')}>
                        <input name="reason" required maxLength={1000} placeholder={t('common.reason')} aria-label={t('staff.suspend_reason')} /></ActionForm>}
                      {data.rights.manage && item.state === 'suspended' && <ActionForm inline action={api + 'resume'} back={back} hidden={hidden} submit={t('act.resume')}>
                        <input name="reason" required maxLength={1000} placeholder={t('common.reason')} aria-label={t('staff.resume_reason')} /></ActionForm>}
                      {data.rights.manage && item.state !== 'ended' && <ActionForm inline action={api + 'end'} back={back} hidden={hidden} submit={t('act.end')}>
                        <input name="reason" required maxLength={1000} placeholder={t('common.reason')} aria-label={t('staff.end_reason')} /></ActionForm>}
                      {data.rights.manage && ['signed', 'ended'].includes(item.state) && <ActionForm inline action={api + 'renew'} back={back} hidden={hidden} submit={t('staff.renew')}>
                        <input name="startsOn" type="date" required aria-label={t('staff.renew_start')} /><input name="endsOn" type="date" required aria-label={t('staff.renew_end')} /></ActionForm>}
                    </div></td></tr>
                );
              })}
            </Table>
          )}
        </Panel>
      </main>
    );
  }

  const scopes = await teaContexts(settings, actor);
  return (
    <main id="contenu" className="studio">
      {crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('staff.title')}</h1><p>{t('staff.pick_scope')}</p></section>
      {notice}
      {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : (
        <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>
      )}
    </main>
  );
}
