import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { eventLabels, internshipDetails, internshipSpace, internshipStates, partyLabels } from '@/lib/internships/store';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../administration/forms';
import { learner, refusedAs } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('myplc.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const api = '/api/v1/stg/';
const relations: Record<string, Key> = { student: 'role.intern', tutor: 'internship.host_supervisor', academic: 'internship.academic_supervisor', company: 'common.company', staff: 'scope.level.institution' };
const logKinds: Record<string, Key> = { log: 'internship.log', milestone: 'internship.milestone', absence: 'attendance.absence' };
const today = () => new Date().toISOString().slice(0, 10);

export default async function Stages({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const id = field(search.id);
  if (scopeIdFormat.test(id)) {
    const data = await internshipDetails(settings, actor, id).catch(refusedAs(null));
    if (data) return <Detail data={data} notice={notice} />;
  }
  const space = await internshipSpace(settings, actor);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('myplc.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('plc.title')}</p><h1>{t('myplc.title')}</h1>
        <p>{t('myplc.lead')}</p></section>
      {notice}
      <Panel title={t('plc.title')} id="liste">
        {space.internships.length === 0 ? <p>{t('empty.no_internship')}</p> : (
          <Table label={t('plc.title')} head={[t('common.internship'), t('common.company'), t('role.intern'), t('common.period'), t('myplc.you_are'), t('common.state')]}>
            {space.internships.map(item => <tr key={item.id}><td><a href={'/stages?id=' + item.id}>{item.title}</a></td><td>{item.company}</td><td>{item.student}</td>
              <td>{item.starts_on} → {item.ends_on}</td><td>{t(relations[item.relation])}</td><td>{t(internshipStates[item.state])}</td></tr>)}
          </Table>
        )}
      </Panel>
      {space.companies.length > 0 && (
        <Editor summary={t('myplc.request')}>
          <ActionForm action={api + 'request'} back="/stages" submit={t('myplc.send_request')}>
            <label>{t('myplc.host_company')}<select name="companyId">{space.companies.map(item => <option key={item.id} value={item.id}>{item.name}{item.city ? ' — ' + item.city : ''}</option>)}</select></label>
            {space.registrations.length > 0 ? (
              <>
                <label>{t('company.event.registered')}<select name="registrationId">{space.registrations.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
                <label>{t('myplc.placement_unit')}<select name="unitId" defaultValue=""><option value="">{t('myplc.none_f')}</option>{space.registrations.flatMap(item => item.units).map(unit => <option key={unit.id} value={unit.id}>{unit.title}</option>)}</select></label>
              </>
            ) : <label>{t('myplc.program_followed')}<input name="freeTraining" required maxLength={300} /></label>}
            <label className="studio-wide">{t('myplc.placement_title')}<input name="title" required maxLength={300} /></label>
            <label className="studio-wide">{t('myplc.missions')}<textarea name="missions" required rows={4} maxLength={8000} /></label>
            <label>{t('common.place')}<input name="place" maxLength={300} /></label>
            <label>{t('common.start')}<input type="date" name="startsOn" required /></label>
            <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
            <label>{t('myplc.hours_per_week')}<input name="weeklyHours" required inputMode="numeric" defaultValue="35" /></label>
          </ActionForm>
        </Editor>
      )}
      {space.companies.length === 0 && <p className="card-note">{t('myplc.no_company')}</p>}
    </main>
  );
}

type Data = Awaited<ReturnType<typeof internshipDetails>>;
async function Detail({ data, notice }: { data: Data; notice: React.ReactNode }) {
  const { t } = await speak();
  const item = data.internship;
  const back = '/stages?id=' + item.id;
  const party = data.relation;
  const signed = new Set(data.signatures.map(row => row.party));
  const mySide = party === 'student' ? 'student' : party === 'company' ? 'company' : data.rights?.sign ? 'institution' : null;
  const running = ['active', 'report'].includes(item.state);
  const manage = !!data.rights?.manage;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/stages">{t('myplc.title')}</a> › <span aria-current="page">{item.title}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t(relations[party])} · {data.scope}</p><h1>{item.title}</h1>
        <p>{t('myplc.summary', { student: data.student, company: data.company, from: item.starts_on, to: item.ends_on, hours: item.weekly_hours })} · <Badge tone={item.state === 'validated' ? 'ok' : item.state === 'broken' ? 'danger' : 'info'}>{t(internshipStates[item.state])}</Badge></p></section>
      {notice}
      <Panel title={t('myplc.mission')} id="mission">
        <p>{item.missions}</p>
        <p className="muted">{data.unit ? t('myplc.unit_prefix') + data.unit : t('myplc.program_prefix') + (item.free_training ?? '')}{item.place ? ' · Lieu : ' + item.place : ''}</p>
        {party === 'student' && ['requested', 'approved'].includes(item.state) && <ActionForm inline action={api + 'cancel'} back={back} hidden={{ internshipId: item.id }} submit={t('myplc.cancel')} confirm={t('myplc.cancel_warning')} />}
        {manage && item.state === 'requested' && (
          <ActionForm action={api + 'decide'} back={back} hidden={{ internshipId: item.id }} submit={t('myplc.save_decision')}>
            <label>{t('myplc.decision')}<select name="decision"><option value="approved">{t('act.accept')}</option><option value="rejected">{t('act.refuse')}</option></select></label>
            <label className="studio-wide">{t('myplc.observation')}<input name="note" maxLength={2000} /></label>
          </ActionForm>
        )}
      </Panel>

      <Panel title={t('myplc.supervision')} id="encadrement">
        <ul>{data.supervisors.filter(row => !row.ended_at).map(row => <li key={row.role + row.assigned_at}>{row.role === 'company' ? t('internship.host_supervisor') : t('internship.academic_supervisor')} : {row.name}</li>)}</ul>
        {!data.tutor && !['requested', 'rejected', 'cancelled', 'validated', 'broken'].includes(item.state) && <p className="studio-notice" role="note">{t('myplc.no_company_tutor')}</p>}
        {data.team.length > 0 && ['approved', 'signing', 'active', 'report'].includes(item.state) && (party === 'company' || manage) && (
          <ActionForm inline action={api + 'supervisors'} back={back} hidden={{ internshipId: item.id, role: 'company' }} submit={t('myplc.appoint_company_tutor')}>
            <label>{t('internship.host_supervisor')}<select name="accountId">{data.team.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          </ActionForm>
        )}
        {manage && data.people.length > 0 && ['approved', 'signing', 'active', 'report'].includes(item.state) && (
          <ActionForm inline action={api + 'supervisors'} back={back} hidden={{ internshipId: item.id, role: 'academic' }} submit={t('myplc.appoint_tutor')}>
            <label>{t('internship.academic_supervisor')}<select name="accountId">{data.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          </ActionForm>
        )}
      </Panel>

      <Panel title={t('myplc.agreement')} id="convention">
        {manage && item.state === 'approved' && (data.templates.length === 0 || data.grids.length === 0
          ? <p>{t('myplc.need_template')}</p>
          : <ActionForm action={api + 'agreement'} back={back} hidden={{ internshipId: item.id }} submit={t('myplc.make_agreement')}>
              <label>{t('myplc.template')}<select name="templateId">{data.templates.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
              <label>{t('myplc.grid')}<select name="gridId">{data.grids.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
            </ActionForm>)}
        {item.agreement ? (
          <>
            <pre className="agreement">{item.agreement}</pre>
            <p className="muted">{t('doc.fingerprint')} {item.agreement_sha256?.slice(0, 16)}… · {t('doc.signed_by')} : {(['student', 'company', 'institution'] as const).map(key => `${t(partyLabels[key])} ${signed.has(key) ? '✓' : '—'}`).join(' · ')}</p>
            <p><a className="action" href={`/documents/acte?nature=convention&id=${item.id}`}>{t('doc.show_print')}</a></p>
            {item.state === 'signing' && mySide && !signed.has(mySide) && (
              <ActionForm inline action={api + 'sign'} back={back} hidden={{ internshipId: item.id, sha256: item.agreement_sha256 ?? '' }} submit={t('myplc.sign_for') + t(partyLabels[mySide]).toLowerCase()} />
            )}
          </>
        ) : <p>{t('myplc.agreement_help')}</p>}
      </Panel>

      {!['requested', 'rejected', 'cancelled'].includes(item.state) && (
        <Panel title={t('myplc.logbook')} id="journal">
          {running && ['student', 'tutor', 'academic'].includes(party) && (
            <ActionForm action={api + 'log'} back={back} hidden={{ internshipId: item.id }} submit={t('common.add')}>
              <label>{t('common.date')}<input type="date" name="entryOn" required defaultValue={today()} /></label>
              <label>{t('common.nature')}<select name="kind"><option value="log">{t('internship.log')}</option><option value="milestone">{t('internship.milestone')}</option>{party !== 'student' && <option value="absence">{t('myplc.absence')}</option>}</select></label>
              <label className="studio-wide">{t('myplc.content')}<textarea name="body" required rows={3} maxLength={8000} /></label>
            </ActionForm>
          )}
          {data.logs.length === 0 ? <p>{t('myplc.no_entry')}</p> : <ul>{data.logs.map((row, index) => <li key={index}><strong>{row.entry_on} · {t(logKinds[row.kind])}</strong> — {row.body} <span className="muted">({row.author})</span></li>)}</ul>}
        </Panel>
      )}

      {!['requested', 'rejected', 'cancelled'].includes(item.state) && (
        <Panel title={t('myplc.exchanges')} id="echanges">
          {data.messages.length === 0 ? <p>{t('empty.no_message')}</p> : <ul>{data.messages.map((row, index) => <li key={index}><strong>{row.author}</strong> : {row.body}</li>)}</ul>}
          <ActionForm inline action={api + 'message'} back={back} hidden={{ internshipId: item.id }} submit={t('common.send')}>
            <label className="studio-wide">{t('common.message')}<input name="body" required maxLength={8000} /></label>
          </ActionForm>
        </Panel>
      )}

      {['active', 'report', 'evaluated', 'validated'].includes(item.state) && (
        <Panel title={t('myplc.report')} id="rapport">
          {data.reports.length === 0 ? <p>{t('myplc.no_report')}</p> : <ul>{data.reports.map(row => <li key={row.id}>{t('myplc.report_version', { version: row.version, confidential: row.confidential ? t('myplc.confidential_suffix') : '' })} — <a href={api + 'reports/' + row.id}>{row.filename}</a></li>)}</ul>}
          {party === 'student' && running && (
            <form method="post" action={api + 'reports'} encType="multipart/form-data" className="studio-inline">
              <Hidden values={{ return: back, internshipId: item.id }} />
              <input type="file" name="file" required accept=".pdf" aria-label={t('myplc.report_pdf')} />
              <label className="studio-check"><input type="checkbox" name="confidential" /> {t('myplc.confidential')}</label>
              <button className="secondary" type="submit">{t('myplc.file_report')}</button>
            </form>
          )}
        </Panel>
      )}

      {['report', 'evaluated', 'validated'].includes(item.state) && (
        <Panel title={t('myplc.assessments')} id="evaluations">
          {data.reviews.map(row => <p key={row.role}><strong>{row.role === 'company' ? t('common.company') : t('internship.academic_supervisor')}</strong> : {row.mark} / {data.grid?.scale} — {row.scores.map(score => `${score.label} ${score.score}`).join(', ')}{row.comment ? ' · ' + row.comment : ''}</p>)}
          {party === 'student' && item.state !== 'validated' && <p>{t('myplc.assessments_later')}</p>}
          {item.state === 'report' && data.grid && ['tutor', 'academic'].includes(party) && !data.reviews.some(row => row.role === (party === 'tutor' ? 'company' : 'academic')) && (
            <ActionForm action={api + 'review'} back={back} hidden={{ internshipId: item.id }} submit={t('myplc.save_assessment')}>
              {data.grid.criteria.map((criterion, index) => <label key={index}>{t('myplc.criterion_label', { label: criterion.label, weight: criterion.weight, scale: data.grid!.scale })}<input name={'score' + index} required inputMode="decimal" /></label>)}
              <label className="studio-wide">{t('myplc.appraisal')}<textarea name="comment" rows={2} maxLength={4000} /></label>
            </ActionForm>
          )}
          {data.rights?.validate && item.state === 'evaluated' && (
            <ActionForm action={api + 'validate'} back={back} hidden={{ internshipId: item.id }} submit={t('myplc.validate')} confirm={t('myplc.mark_sent')}>
              <label>{t('myplc.final_mark')}<input name="mark" inputMode="decimal" /></label>
            </ActionForm>
          )}
          {item.state === 'validated' && <p><Badge tone="ok">{t('myplc.validated')}</Badge> Note : {data.mark}</p>}
        </Panel>
      )}

      <Panel title={t('common.events')} id="evenements">
        {data.events.length === 0 ? <p>{t('myplc.no_event')}</p> : <ul>{data.events.map((row, index) => <li key={index}>{t(eventLabels[row.kind])} — {row.reason}{row.new_end ? ` (nouvelle fin : ${row.new_end})` : ''} <span className="muted">({row.actor})</span></li>)}</ul>}
        {!['rejected', 'cancelled', 'validated', 'broken'].includes(item.state) && (
          <Editor summary={t('myplc.report_event')}>
            <ActionForm action={api + 'event'} back={back} hidden={{ internshipId: item.id }} submit={t('common.save')}>
              <label>{t('common.event')}<select name="kind">
                <option value="dispute">{t('myplc.dispute')}</option>
                {party !== 'tutor' && <option value="tutor_absent">{t('myplc.company_tutor_missing')}</option>}
                {manage && <><option value="resolve">{t('myplc.dispute_settled')}</option><option value="extend">{t('myplc.extension')}</option><option value="postpone">{t('myplc.postponement')}</option><option value="break">{t('myplc.termination')}</option></>}
              </select></label>
              {manage && <><label>{t('myplc.new_start')}<input type="date" name="newStart" /></label><label>{t('myplc.new_end')}<input type="date" name="newEnd" /></label></>}
              <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
    </main>
  );
}
