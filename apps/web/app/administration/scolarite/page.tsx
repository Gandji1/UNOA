import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { sisContexts, sisOverview, studentRecord } from '@/lib/students/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('scol.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/scolarite';
const api = '/api/v1/sis/';
const registrationStates: Record<string, [Key, 'ok' | 'warn' | 'muted']> = { pending: ['common.pending', 'warn'], validated: ['state.validated_f', 'ok'], cancelled: ['state.cancelled_f', 'muted'] };
const kinds: Record<string, Key> = { first: 'enrol.first', renewal: 'enrol.renewal', change: 'enrol.change' };
const statusActions: [string, Key, string[]][] = [
  ['suspend', 'act.suspend', ['active']], ['resume', 'act.resume', ['suspended', 'interrupted']],
  ['interrupt', 'act.interrupt', ['active', 'suspended']],
  ['withdraw', 'scol.withdraw', ['active', 'suspended', 'interrupted']], ['graduate', 'scol.graduate', ['active']],
];

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Scolarite({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const denied = <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('scol.title')}</h1>{notice}<p>{t('common.item_denied')}</p></section></main>;
  const crumbs = (...parts: [string, string?][]) => <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <a href={path}>{t('scol.title')}</a>
    {parts.map(([label, href], index) => <span key={index}> › {href ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}</span>)}</nav>;

  // ------------------------------------------------------------- student
  const studentId = field(search.etudiant);
  if (scopeIdFormat.test(studentId)) {
    const data = await studentRecord(settings, actor, studentId).catch(refused);
    if (!data || !data.rights?.read) return denied;
    const { student } = data;
    const back = `${path}?etudiant=${student.id}`;
    return (
      <main id="contenu" className="studio">
        {crumbs([student.institution, `${path}?etablissement=${student.institution_id}`], [student.matricule])}
        <section className="studio-heading"><p className="eyebrow">{t('scol.record_of', { matricule: student.matricule })}</p><h1>{student.name ?? t('role.student')}</h1>
          <p><Badge tone={student.status === 'active' ? 'ok' : 'muted'}>{t(data.statusLabels[student.status])}</Badge>
            <span className="muted">{t('scol.opened_on', { email: student.email ?? '', at: moment(student.created_at) })}</span></p></section>
        {notice}
        <section className="facts" aria-label={t('scol.credits')}>
          <div><span>{t('scol.credits_earned')}</span><strong>{data.credits.acquired}</strong></div>
          <div><span>{t('scol.credits_running')}</span><strong>{data.credits.pending}</strong></div>
          <div><span>{t('scol.credits_required')}</span><strong>{data.credits.required}</strong></div>
        </section>
        <Panel title={t('scol.administrative')} id="inscriptions">
          <Table label={t('scol.enrolments')} head={[t('scol.year'), t('common.nature'), t('scol.program'), t('scol.cohort'), t('common.state'), '']}>
            {data.registrations.map(item => (
              <tr key={item.id}><td>{item.academic_year}</td><td>{t(kinds[item.kind])}</td><td>{item.program_title}</td><td>{item.cohort}</td>
                <td><Badge tone={registrationStates[item.state][1]}>{t(registrationStates[item.state][0])}</Badge>{item.conditions && <p className="muted">{item.conditions}</p>}</td>
                <td>{data.rights?.validate && item.state === 'pending' && item.created_by !== actor && (
                  <ActionForm inline action={api + 'validate'} back={back} hidden={{ registrationId: item.id }} submit={t('act.validate')}>
                    <input name="conditions" maxLength={1000} placeholder={t('scol.conditions')} aria-label={t('common.conditions')} />
                  </ActionForm>
                )}{data.rights?.validate && item.state !== 'cancelled' && item.created_by !== actor && (
                  <ActionForm inline action={api + 'cancel'} back={back} hidden={{ registrationId: item.id }} submit={t('common.cancel')}>
                    <input name="reason" required maxLength={1000} placeholder={t('common.reason')} aria-label={t('scol.cancel_reason')} />
                  </ActionForm>
                )}{item.state === 'pending' && item.created_by === actor && <span className="muted">{t('scol.validation_by_other')}</span>}</td></tr>
            ))}
          </Table>
          {(data.rights?.enrol || data.rights?.status) && data.cohorts.length > 0 && (
            <Editor summary={t('scol.renew_or_change')}>
              <ActionForm action={api + 'register'} back={back} hidden={{ studentId: student.id }} submit={t('scol.save_request')}>
                <label>{t('scol.cohort')}<select name="cohortId">{data.cohorts.map(item => <option key={item.id} value={item.id}>{item.label} · {item.academic_year}</option>)}</select></label>
                <label>{t('common.nature')}<select name="kind"><option value="renewal">{t('enrol.renewal')}</option>{data.rights?.status && <option value="change">{t('scol.change_program')}</option>}</select></label>
                <label className="studio-wide">{t('scol.change_reason')}<input name="reason" maxLength={1000} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
        <Panel title={t('scol.academic_enrolment')} id="ue">
          {data.units.length === 0 ? <p>{t('scol.after_validation')}</p> : (
            <Table label={t('scol.units')} head={[t('common.period'), t('scol.unit'), t('scol.credits'), t('scol.situation'), '']}>
              {data.units.map(unit => (
                <tr key={unit.registration_id + unit.unit_id}><td>{unit.period}</td><td>{unit.code} — {unit.title}{unit.optional && <Badge tone="info">option</Badge>}</td>
                  <td>{Number(unit.credits)}</td><td>{unit.state === 'registered' ? t('credit.enrolled') : unit.state === 'validated' ? t('credit.earned') : unit.state === 'withdrawn' ? t('credit.not_taken') : t('scol.not_chosen')}</td>
                  <td>{data.rights?.enrol && unit.state !== 'validated' && (
                    <ActionForm inline action={api + 'units'} back={back} hidden={{ registrationId: unit.registration_id, unitId: unit.unit_id, state: unit.state === 'registered' ? 'withdrawn' : 'registered' }}
                      submit={unit.state === 'registered' ? t('common.remove') : t('act.enrol')} />
                  )}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
        {data.rights?.status && (
          <Panel title={t('common.status')} id="statut">
            <div className="studio-actions">
              {statusActions.filter(([, , from]) => from.includes(student.status)).map(([action, label]) => (
                <ActionForm key={action} inline action={api + action} back={back} hidden={{ studentId: student.id }} submit={t(label)}>
                  <input name="reason" required maxLength={1000} placeholder={t('common.reason')} aria-label={t('scol.reason_for', { what: t(label) })} />
                </ActionForm>
              ))}
            </div>
          </Panel>
        )}
        <Panel title={t('common.history')} id="historique">
          <ul>{data.events.map((item, index) => <li key={index}>{moment(item.occurred_at)} — <code>{item.kind}</code> {item.detail} {item.actor && <span className="muted">· {item.actor}</span>}</li>)}</ul>
          <p><a href={`${api}students/${student.id}/export`}>{t('scol.export_file')}</a></p>
        </Panel>
      </main>
    );
  }

  // --------------------------------------------------------- institution
  const institutionId = field(search.etablissement);
  if (scopeIdFormat.test(institutionId)) {
    const data = await sisOverview(settings, actor, institutionId, field(search.q)).catch(refused);
    if (!data) return denied;
    const back = `${path}?etablissement=${institutionId}`;
    const openCohorts = data.cohorts.filter(item => item.state === 'open');
    return (
      <main id="contenu" className="studio">
        {crumbs([data.institution.label])}
        <section className="studio-heading"><p className="eyebrow">{t('scol.title')}</p><h1>{data.institution.label}</h1>
          <p>{t('scol.lead')}</p></section>
        {notice}
        <Panel title={t('scol.matricule')} id="matricule">
          <p>{data.rule ? <>{t('scol.pattern_in_force_prefix')} <code>{data.rule.pattern}</code>{t('scol.next_number', { value: data.rule.next_value })}</> : t('scol.no_pattern')}</p>
          {data.rights.manage && (
            <ActionForm inline action={api + 'rule'} back={back} hidden={{ institutionId }} submit={t('scol.save_pattern')}>
              <input name="pattern" required maxLength={60} defaultValue={data.rule?.pattern ?? ''} placeholder="ex. {AAAA}-{SEQ:5}" aria-label="Motif de matricule ({AAAA}, {AA}, {SEQ:n})" />
            </ActionForm>
          )}
        </Panel>
        <Panel title={t('scol.cohorts')} id="cohortes">
          {data.cohorts.length === 0 ? <p>{t('scol.no_cohort')}</p> : (
            <Table label={t('scol.cohorts')} head={[t('scol.cohort'), t('scol.program'), t('scol.year'), t('common.period'), t('scol.enrolled_count'), t('scol.groups'), t('common.state'), '']}>
              {data.cohorts.map(item => (
                <tr key={item.id}><td>{item.label} <code>{item.code}</code></td><td>{item.program_code}</td><td>{item.academic_year}</td>
                  <td>{item.starts_on} → {item.ends_on}</td><td>{item.registered}{item.capacity ? ' / ' + item.capacity : ''}</td><td>{item.groups.join(', ') || '—'}</td>
                  <td>{item.state === 'open' ? <Badge tone="ok">{t('state.open_f')}</Badge> : <Badge tone="muted">{t('state.closed_f')}</Badge>}</td>
                  <td>{data.rights.manage && item.state === 'open' && <>
                    <ActionForm inline action={api + 'groups'} back={back} hidden={{ cohortId: item.id }} submit={t('scol.add_group')}>
                      <input name="label" required maxLength={120} placeholder={t('scol.group')} aria-label={t('scol.new_group_of') + item.label} />
                    </ActionForm>
                    <ActionForm inline action={api + 'close-cohort'} back={back} hidden={{ cohortId: item.id }} submit={t('act.close_item')} />
                  </>}</td></tr>
              ))}
            </Table>
          )}
          {data.rights.manage && (
            <Editor summary={t('scol.new_cohort')}>
              {data.versions.length === 0 ? <p>{t('scol.no_published_program')}</p> : (
                <ActionForm action={api + 'cohorts'} back={back} submit={t('scol.create_cohort')}>
                  <label>{t('scol.program')}<select name="versionId">{data.versions.map(item => <option key={item.id} value={item.id}>{item.code} — {item.title} (v{item.number})</option>)}</select></label>
                  <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
                  <label>{t('common.name_of')}<input name="label" required maxLength={160} /></label>
                  <label>{t('scol.academic_year')}<input name="academicYear" required pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027" /></label>
                  <label>{t('common.start')}<input type="date" name="startsOn" required /></label>
                  <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
                  <label>{t('scol.capacity')}<input type="number" name="capacity" min={1} /></label>
                </ActionForm>
              )}
            </Editor>
          )}
        </Panel>
        <Panel title={t('scol.admitted_to_enrol')} id="admis">
          {data.admitted.length === 0 ? <p>{t('scol.no_admission_pending')}</p> : (
            <Table label={t('state.admitted')} head={[t('role.candidate'), t('scol.receipt'), t('scol.program'), t('company.event.registered')]}>
              {data.admitted.map(item => (
                <tr key={item.id}><td>{item.name ?? '—'}</td><td>{item.receipt}</td><td>{item.program_title}</td>
                  <td>{data.rights.enrol && (openCohorts.filter(cohort => cohort.version_id === item.version_id).length === 0 ? <span className="muted">{t('scol.no_open_cohort')}</span> : (
                    <ActionForm inline action={api + 'enrol'} back={back} hidden={{ applicationId: item.id }} submit={t('act.enrol')}>
                      <select name="cohortId" aria-label={t('scol.cohort')}>{openCohorts.filter(cohort => cohort.version_id === item.version_id).map(cohort => <option key={cohort.id} value={cohort.id}>{cohort.label} · {cohort.academic_year}</option>)}</select>
                    </ActionForm>
                  ))}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
        {data.pending.length > 0 && (
          <Panel title={t('scol.to_validate')} id="a-valider">
            <Table label={t('state.to_validate')} head={[t('scol.matricule'), t('role.student'), t('scol.cohort'), t('scol.year'), t('common.nature')]}>
              {data.pending.map(item => <tr key={item.id}><td>{item.matricule}</td><td>{item.name ?? '—'}</td><td>{item.cohort}</td><td>{item.academic_year}</td><td>{t(kinds[item.kind])}</td></tr>)}
            </Table>
          </Panel>
        )}
        <Panel title={t('role.students')} id="etudiants" actions={
          <form method="get" action={path} className="studio-inline"><input type="hidden" name="etablissement" value={institutionId} />
            <input name="q" defaultValue={field(search.q)} placeholder={t('scol.matricule_or_name')} aria-label={t('scol.search_student')} maxLength={80} />
            <button className="secondary" type="submit">{t('common.search')}</button></form>}>
          {data.students.length === 0 ? <p>{t('scol.no_student')}</p> : (
            <Table label={t('role.students')} head={[t('scol.matricule'), t('common.name'), t('common.status'), t('scol.opened_on')]}>
              {data.students.map(item => <tr key={item.id}><td><a href={`${path}?etudiant=${item.id}`}>{item.matricule}</a></td><td>{item.name ?? '—'}</td><td>{item.status}</td><td>{moment(item.created_at)}</td></tr>)}
            </Table>
          )}
        </Panel>
      </main>
    );
  }

  const institutions = await sisContexts(settings, actor);
  return (
    <main id="contenu" className="studio">
      {crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('scol.title')}</h1><p>{t('common.pick_institution')}</p></section>
      {notice}
      {institutions.length === 0 ? <p className="card-note">{t('scol.no_institution')}</p> : (
        <ul className="program-grid">{institutions.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?etablissement=${item.id}`}>{item.label}</a></h2></li>)}</ul>
      )}
    </main>
  );
}
