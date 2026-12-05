import type { Metadata } from 'next';
import { levelLabels, outcomeLabels, projectDetails, projectStates, roleLabels } from '@/lib/theses/store';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('work.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/thesis/';
const defenseStates: Record<string, Key> = { planned: 'state.preparing', convened: 'defense.convened', held: 'defense.held', cancelled: 'state.cancelled_f' };

export default async function Projet({ searchParams }: { searchParams: Promise<{ id?: string; error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = search.id ? await projectDetails(settings, actor, search.id).catch(refusedAs(null)) : null;
  if (!data) {
    return <main id="contenu" className="studio"><section className="studio-heading"><h1>{t('work.title')}</h1></section><p className="studio-notice" role="alert">{t('work.not_found')}</p></main>;
  }
  const { project } = data;
  const back = `/memoires/projet?id=${project.id}`;
  const hidden = { projectId: project.id };
  const can = data.rights;
  const supervisor = data.supervision.some(item => item.account_id === actor && !item.ended_at);
  const isDirector = data.director === actor;
  const active = data.defenses.find(item => ['planned', 'convened'].includes(item.state));
  const held = data.defenses.find(item => item.state === 'held');
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/memoires/mes">{t('thes.title')}</a> › <span aria-current="page">{project.title}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t(levelLabels[project.level])} · {data.author}{project.confidential ? ' · confidentiel' : ''}</p><h1>{project.title}</h1>
        <p><Badge tone={project.state === 'archived' ? 'ok' : project.state === 'rejected' ? 'danger' : 'info'}>{t(projectStates[project.state])}</Badge>{data.validation_note ? ` ${data.validation_note}` : ''}</p></section>
      <Notice t={t} error={search.error} message={search.message} />

      <Panel title={t('work.protocol')} id="protocole">
        {data.abstract && <p>{data.abstract}</p>}
        {project.protocol ? <pre className="minutes">{project.protocol}</pre> : <p>{t('work.protocol_to_write')}</p>}
        {data.own && ['draft', 'rejected'].includes(project.state) && <>
          <ActionForm action={api + 'protocol'} back={back} hidden={hidden} submit={t('work.save_protocol')}>
            <label className="studio-wide">{t('work.protocol_fields')}<textarea name="protocol" required rows={8} maxLength={20000} defaultValue={project.protocol ?? ''} /></label>
          </ActionForm>
          {project.protocol && <ActionForm inline action={api + 'submit'} back={back} hidden={hidden} submit={t('work.submit')} />}
        </>}
        {can?.validate && project.state === 'submitted' && !data.own && !supervisor && (
          <ActionForm action={api + 'validate-project'} back={back} hidden={hidden} submit={t('act.decide')}>
            <label>{t('work.decision')}<select name="decision"><option value="validated">{t('work.validate')}</option><option value="rejected">{t('work.to_revise')}</option></select></label>
            <label className="studio-wide">{t('work.observation')}<textarea name="note" maxLength={2000} /></label>
          </ActionForm>
        )}
      </Panel>

      <Panel title={t('work.supervision')} id="encadrement">
        <ul>{data.supervision.map(item => <li key={item.account_id + String(item.ended_at)}>{item.name} — {item.role === 'director' ? t('role.director') : t('work.co_supervisor')} ({item.qualification})
          {item.ended_at ? <> <Badge tone="muted">fin : {item.end_reason}</Badge></> : can?.manage && <ActionForm inline action={api + 'end-supervision'} back={back} hidden={{ ...hidden, accountId: item.account_id }} submit={t('act.end')}>
            <label>{t('common.reason')}<input name="reason" required maxLength={500} /></label></ActionForm>}</li>)}</ul>
        {!data.director && project.state !== 'draft' && <p className="studio-notice" role="alert">{t('work.no_supervisor')}</p>}
        {can?.manage && (
          <Editor summary={t('work.appoint_supervisor')}>
            <ActionForm action={api + 'supervise'} back={back} hidden={hidden} submit={t('work.appoint')}>
              <label>{t('common.person')}<select name="accountId">{data.candidates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>{t('common.role')}<select name="role"><option value="director">{t('role.director')}</option><option value="co_director">{t('work.co_supervisor')}</option></select></label>
              <label className="studio-wide">{t('work.qualification')}<input name="qualification" required maxLength={300} /></label>
            </ActionForm>
          </Editor>
        )}
        {data.milestones.length > 0 && <ul>{data.milestones.map(item => <li key={item.id}>{item.label} — {item.due_on} {item.done_at ? <Badge tone="ok">atteint</Badge>
          : (data.own || supervisor) && <ActionForm inline action={api + 'milestone-done'} back={back} hidden={{ ...hidden, milestoneId: item.id }} submit={t('work.mark_reached')} />}</li>)}</ul>}
        {isDirector && <ActionForm inline action={api + 'milestones'} back={back} hidden={hidden} submit={t('work.add_milestone')}>
          <label>{t('internship.milestone')}<input name="label" required maxLength={200} /></label><label>{t('common.deadline')}<input type="date" name="dueOn" required /></label></ActionForm>}
      </Panel>

      <Panel title={t('work.versions')} id="versions">
        {data.own && (project.state === 'validated' || project.state === 'defended') && (
          <form method="post" action={api + 'drafts'} encType="multipart/form-data" className="studio-inline">
            <Hidden values={{ return: back, projectId: project.id }} />
            <label>{t('common.nature')}<select name="kind">{project.state === 'validated' ? <option value="draft">{t('work.working_version')}</option> : <><option value="corrected">{t('work.corrected_version')}</option><option value="final">{t('work.final_version')}</option></>}</select></label>
            <input type="file" name="file" required accept=".pdf" aria-label={t('work.pdf')} />
            <button className="secondary" type="submit">{t('act.deposit')}</button>
          </form>
        )}
        {data.drafts.length === 0 ? <p>{t('empty.no_version')}</p> : data.drafts.map(draft => (
          <section key={draft.id} className="studio-panel">
            <h3>{t('work.version_line', { version: draft.version, kind: draft.kind === 'draft' ? t('work.draft_lc') : draft.kind === 'final' ? t('work.final_lc') : t('work.corrected_lc') })} <a href={`${api}drafts/${draft.id}`}>{draft.filename}</a></h3>
            <p className="muted">{t('work.fingerprint_line', { at: moment(draft.submitted_at), hash: draft.sha256.slice(0, 16) })}</p>
            {draft.checks.map((check, index) => <p key={index}><Badge tone={check.result === 'clear' ? 'ok' : 'danger'}>{check.result === 'clear' ? t('work.integrity_checked') : t('work.plagiarism_suspected')}</Badge>
              {' '}{check.method === 'similarity_report' ? t('work.similarity', { value: check.similarity }) : t('work.human_review')} — {check.note}</p>)}
            <ul>{draft.comments.map((comment, index) => <li key={index}>{t('work.comment_line', { author: comment.author ?? '', at: moment(comment.at), body: comment.body })}</li>)}</ul>
            {(supervisor || data.defenses.some(item => item.members.some(member => member.account_id === actor))) && (
              <ActionForm action={api + 'comments'} back={back} hidden={{ draftId: draft.id }} submit={t('work.comment')}>
                <label className="studio-wide">{t('work.comment_corrections')}<textarea name="body" required maxLength={8000} /></label>
              </ActionForm>
            )}
            {can?.integrity && !data.own && draft.kind === 'draft' && (
              <Editor summary={t('work.integrity_check')}>
                <ActionForm action={api + 'integrity'} back={back} hidden={{ draftId: draft.id }} submit={t('work.save_check')}>
                  <label>{t('common.method')}<select name="method"><option value="similarity_report">{t('work.similarity_report')}</option><option value="manual_review">{t('work.human_review')}</option></select></label>
                  <label>{t('work.similarity_rate')}<input name="similarity" inputMode="numeric" /></label>
                  <label>{t('work.review_result')}<select name="result"><option value="clear">{t('work.clear')}</option><option value="suspected">{t('work.suspected')}</option></select></label>
                  <label className="studio-wide">{t('work.finding')}<textarea name="note" required maxLength={4000} /></label>
                </ActionForm>
              </Editor>
            )}
          </section>
        ))}
      </Panel>

      <Panel title={t('common.defense')} id="soutenance">
        {can?.manage && !active && project.state === 'validated' && (
          <Editor summary={t('work.plan_defence')}>
            <ActionForm action={api + 'defenses'} back={back} hidden={hidden} submit={t('work.plan')}>
              <label>{t('common.modality')}<select name="mode"><option value="onsite">{t('state.on_site')}</option><option value="online">{t('state.online')}</option><option value="hybrid">{t('work.hybrid')}</option></select></label>
              <label>{t('common.datetime_utc')}<input type="datetime-local" name="startsAt" required /></label>
              <label>{t('common.place')}<input name="place" maxLength={300} /></label>
              <label>{t('work.video_link')}<input type="url" name="meetingUrl" maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
        {data.defenses.map(defense => {
          const me = defense.members.find(member => member.account_id === actor);
          return (
            <section key={defense.id} className="studio-panel">
              <h3>{moment(defense.starts_at)} — {defense.mode === 'online' ? t('mode.online') : defense.place} <Badge tone={defense.state === 'held' ? 'ok' : 'info'}>{t(defenseStates[defense.state])}</Badge></h3>
              {defense.meeting_url && defense.state !== 'held' && (me || data.own) && <p><a href={defense.meeting_url} rel="noopener noreferrer">{t('work.join_defence')}</a></p>}
              <Table label={t('thes.jury')} head={[t('common.member'), t('common.role'), t('attendance.one'), 'PV']}>
                {defense.members.map(member => <tr key={member.account_id}><td>{member.name}{member.external ? t('work.external_suffix') : ''}</td><td>{t(roleLabels[member.role])}</td>
                  <td>{member.present === null ? '—' : member.present ? t('attendance.present') : t('attendance.absent')}</td><td>{member.signed ? t('staff.signed_lc') : '—'}</td></tr>)}
              </Table>
              {defense.reports.map(report => <p key={report.account_id}><strong>{t('work.report_of', { name: report.name ?? '' })}</strong> : {report.opinion === 'favourable' ? t('work.favourable_lc') : t('work.unfavourable_lc')} — {report.report}</p>)}
              {can?.manage && defense.state === 'planned' && <div className="studio-actions">
                <ActionForm inline action={api + 'jury'} back={back} hidden={{ defenseId: defense.id }} submit={t('work.add_to_jury')}>
                  <label>{t('common.person')}<select name="accountId">{data.candidates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label>{t('common.role')}<select name="role">{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                  <label className="studio-check"><input type="checkbox" name="external" /> {t('work.external')}</label>
                </ActionForm>
                <ActionForm inline action={api + 'convene'} back={back} hidden={{ defenseId: defense.id }} submit={t('work.summon_jury')} />
                <ActionForm inline action={api + 'cancel'} back={back} hidden={{ defenseId: defense.id }} submit={t('common.cancel')} />
              </div>}
              {me?.role === 'rapporteur' && defense.state === 'planned' && !defense.reports.some(report => report.account_id === actor) && (
                <ActionForm action={api + 'reports'} back={back} hidden={{ defenseId: defense.id }} submit={t('work.file_report')}>
                  <label>{t('work.opinion')}<select name="opinion"><option value="favourable">{t('work.favourable')}</option><option value="unfavourable">{t('state.unfavourable')}</option></select></label>
                  <label className="studio-wide">{t('common.report')}<textarea name="report" required rows={5} maxLength={20000} /></label>
                </ActionForm>
              )}
              {me?.role === 'president' && defense.state === 'convened' && (
                <ActionForm action={api + 'hold'} back={back} hidden={{ defenseId: defense.id }} submit={t('work.issue_minutes')}>
                  <fieldset className="studio-wide"><legend>{t('jury.members_present')}</legend>{defense.members.map(member => <label key={member.account_id} className="studio-check">
                    <input type="checkbox" name="present" value={member.account_id} defaultChecked /> {member.name}</label>)}</fieldset>
                  <label>{t('work.decision')}<select name="outcome">{Object.entries(outcomeLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                  <label>{t('work.mark_optional')}<input name="mark" inputMode="decimal" /></label>
                  <label className="studio-wide">{t('jury.deliberation')}<textarea name="minutes" maxLength={8000} /></label>
                </ActionForm>
              )}
              {defense.minutes && <><pre className="minutes">{defense.minutes}</pre><p className="muted">{t('jury.fingerprint')} <code>{defense.minutes_sha256}</code></p></>}
              {me?.present && defense.state === 'held' && !me.signed && <ActionForm inline action={api + 'sign'} back={back} hidden={{ defenseId: defense.id }} submit={t('jury.sign_minutes')} />}
            </section>
          );
        })}
      </Panel>

      <Panel title={t('work.final_filing')} id="depot">
        {data.deposit ? <p>{t('work.deposit_line', { at: moment(data.deposit.deposited_at), embargo: data.deposit.embargo_until ? t('work.embargo_suffix', { until: data.deposit.embargo_until, reason: data.deposit.embargo_reason ?? '' }) : t('work.no_embargo') })}</p>
          : isDirector && project.state === 'defended' && held ? (
            <ActionForm action={api + 'accept-deposit'} back={back} hidden={hidden} submit={t('work.accept_final')}>
              <label>{t('work.embargo_until')}<input type="date" name="embargoUntil" /></label>
              <label className="studio-wide">{t('work.embargo_reason')}<input name="embargoReason" maxLength={1000} /></label>
            </ActionForm>
          ) : <p>{t('work.final_help')}</p>}
      </Panel>
    </main>
  );
}
