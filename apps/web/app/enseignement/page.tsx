import type { Metadata } from 'next';
import { requestStates, teacherDashboard } from '@/lib/teachers/studio';
import { formatInZone } from '@unoa/domain/time';
import { ActionForm, Badge, Editor, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { format, resolved, t } = await speak();
  return { title: t('teach.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/lms/course-requests/';
const back = '/enseignement';
const versionStates: Record<string, [Key, 'warn' | 'info']> = { draft: ['state.draft', 'warn'], review: ['state.in_validation', 'info'] };
const kindLabels: Record<string, Key> = { quiz: 'assess.kind.test', assignment: 'assess.kind.homework', exam: 'assess.kind.exam' };

export default async function Enseignement({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { format, resolved, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await teacherDashboard(settings, actor);
  const figures = data.figures;
  const nothing = data.offerings.length === 0 && data.drafts.length === 0 && data.requests.length === 0;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('teach.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('teach.eyebrow')}</p><h1>{t('teach.title')}</h1>
        <p>{t('teach.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />

      <ul className="admin-grid figures">
        <li><strong>{figures.offerings}</strong><span className="muted">{t('teach.offerings_running')}</span></li>
        <li><strong>{figures.learners}</strong><span className="muted">{t('teach.students_followed')}</span></li>
        <li><strong>{figures.progress === null ? '—' : figures.progress + ' %'}</strong><span className="muted">{t('teach.average_progress')}</span></li>
        <li><strong>{figures.waiting}</strong><span className="muted">{t('teach.papers_to_mark')}</span></li>
        <li><strong>{figures.sessions}</strong><span className="muted">{t('teach.sessions_to_come')}</span></li>
        <li><strong>{figures.drafts}</strong><span className="muted">{t('teach.courses_in_writing')}</span></li>
      </ul>

      {nothing && <p className="card-note">{t('teach.no_teaching')} <a href="/enseignement/carriere">{t('teach.your_file')}</a>.</p>}

      {data.grading.length > 0 && (
        <Panel title={t('teach.to_mark')} id="corriger">
          <Table label={t('teach.papers_waiting')} head={[t('teach.assessment'), t('teach.cohort'), t('common.nature'), t('common.closing'), t('teach.papers'), '']}>
            {data.grading.map(item => (
              <tr key={item.assessment_id}><td>{item.title}</td><td>{item.offering}</td><td>{t(kindLabels[item.kind]) ?? item.kind}</td>
                <td>{format.day(item.closes_at, resolved.timeZone)}</td><td><Badge tone="warn">{item.waiting}</Badge></td>
                <td><a className="secondary" href={`/evaluations/gestion?offering=${item.offering_id}`}>{t('teach.mark')}</a></td></tr>
            ))}
          </Table>
        </Panel>
      )}

      <Panel title={t('teach.my_courses_cohorts')} id="cours">
        {data.offerings.length === 0 ? <p>{t('teach.no_cohort')}</p> : (
          <Table label={t('teach.cohorts')} head={[t('teach.course'), t('teach.cohort'), t('common.period'), t('role.students'), t('common.progress'), '']}>
            {data.offerings.map(item => {
              const expected = item.learners * item.lessons;
              return (
                <tr key={item.id}><td>{item.course}</td><td>{item.label} {item.state === 'closed' && <Badge tone="muted">{t('state.closed_lc')}</Badge>}</td>
                  <td>{item.starts_on} → {item.ends_on}</td><td>{item.learners}</td>
                  <td>{expected ? Math.round(item.done / expected * 100) + ' %' : '—'}</td>
                  <td><a href={`/apprendre/${item.id}`}>{t('common.open')}</a> · <a href={`/enseignement/classe?offering=${item.id}`}>{t('teach.my_students')}</a></td></tr>
              );
            })}
          </Table>
        )}
      </Panel>

      <Panel title={t('teach.my_drafts')} id="redaction">
        {data.drafts.length === 0 ? <p>{t('teach.no_draft')}</p> : (
          <Table label={t('teach.writing')} head={[t('teach.course'), t('common.version'), t('teach.modules'), t('teach.lessons'), t('common.state'), '']}>
            {data.drafts.map(item => (
              <tr key={item.id}><td>{item.code} — {item.title}</td><td>v{item.number}</td><td>{item.modules}</td><td>{item.lessons}</td>
                <td><Badge tone={versionStates[item.state][1]}>{t(versionStates[item.state][0])}</Badge></td>
                <td><a className="secondary" href={`/administration/cours?version=${item.id}`}>{t('teach.open_studio')}</a></td></tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title={t('teach.my_sessions')} id="seances">
        {data.sessions.length === 0 ? <p>{t('teach.no_session')}</p> : (
          <ul>{data.sessions.map(item => (
            <li key={item.id}><strong>{item.title}</strong> — {item.offering} · {formatInZone(item.starts_at, item.time_zone)}
              {item.state === 'live' && <Badge tone="ok">{t('teach.live_lc')}</Badge>} · <a href={`/apprendre/${item.offering_id}/seances/${item.id}`}>{t('teach.open_session')}</a></li>
          ))}</ul>
        )}
      </Panel>

      {data.obligations.length > 0 && (
        <Panel title={t('teach.my_duties')} id="obligations">
          <ul>{data.obligations.map(item => <li key={item.id}>{t('teach.obligation_line', { label: item.label, course: item.course ? ' — ' + item.course : '', due: item.due_on })}</li>)}</ul>
          <p className="studio-help">{t('teach.mark_done_from')} <a href="/enseignement/carriere">{t('teach.your_file')}</a>.</p>
        </Panel>
      )}

      <Panel title={t('teach.propose_course')} id="proposer">
        <p className="studio-help">{t('teach.proposal_help')}</p>
        {data.requests.length > 0 && (
          <Table label={t('teach.my_proposals')} head={[t('common.code'), t('common.name_of'), t('teach.unit'), t('common.state'), '']}>
            {data.requests.map(item => (
              <tr key={item.id}><td>{item.code}</td><td>{item.title}</td><td>{item.scope}</td>
                <td><Badge tone={item.state === 'accepted' ? 'ok' : item.state === 'submitted' ? 'info' : 'muted'}>{t(requestStates[item.state])}</Badge>
                  {item.decision_note && <span className="muted"> — {item.decision_note}</span>}</td>
                <td>{item.state === 'submitted' && <ActionForm inline action={api + 'withdraw-request'} back={back} hidden={{ requestId: item.id }} submit={t('common.remove')} />}
                  {item.state === 'accepted' && item.course_id && <a className="secondary" href={`/administration/cours?course=${item.course_id}`}>{t('teach.write')}</a>}</td></tr>
            ))}
          </Table>
        )}
        {data.scopes.length === 0 ? <p className="muted">{t('teach.no_unit')}</p> : (
          <Editor summary={t('teach.new_proposal')}>
            <ActionForm action={api + 'propose'} back={back} submit={t('teach.send_proposal')}>
              <label>{t('teach.unit')}<select name="scopeId">{data.scopes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
              <label>{t('teach.course_code')}<input name="code" required maxLength={32} /></label>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">{t('teach.presentation')}<textarea name="summary" required rows={3} maxLength={4000} /></label>
              <label className="studio-wide">{t('teach.objectives')}<textarea name="objectives" required rows={3} maxLength={4000} /></label>
              <label className="studio-wide">{t('teach.audience')}<input name="audience" maxLength={1000} /></label>
              <label>{t('teach.hours')}<input name="expectedHours" type="number" min={1} step="0.5" /></label>
              <label>{t('common.language')}<input name="language" maxLength={6} defaultValue="fr" /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('teach.my_publications')} id="publications">
        {data.publications ? <p style={{ whiteSpace: 'pre-wrap' }}>{data.publications}</p> : <p>{t('teach.no_publication')}</p>}
        <p className="studio-help">{t('teach.publications_in')} <a href="/enseignement/carriere">{t('teach.your_file')}</a>.</p>
      </Panel>

      <p className="studio-help">{t('teach.file_link_prefix')} <a href="/enseignement/carriere">{t('teach.teacher_file')}</a>.
        {t('teach.library_writing')}<a href="/administration/cours">{t('teach.course_studio')}</a>. {t('teach.assessments_link')}<a href="/evaluations/gestion">{t('teach.assessments_management')}</a>.</p>
    </main>
  );
}
