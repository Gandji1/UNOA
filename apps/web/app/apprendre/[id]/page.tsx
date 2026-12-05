import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatInZone } from '@unoa/domain/time';
import { scopeIdFormat } from '@/lib/iam/settings';
import { canModerate, canTeach, offeringView } from '@/lib/lms/offerings';
import { ActionForm, Badge, Editor, Panel, shortId, Table } from '../../administration/forms';
import { learner, refusedAs, roleLabels } from '../session';
import { liveProvider } from '@/lib/live/provider';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { format, t } = await speak();
  return { title: t('learn.course') };
}
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; message?: string }> };
const kindLabels: Record<string, Key> = { page: 'lesson.reading', video: 'lesson.video', audio: 'lesson.audio', document: 'common.document', link: 'lesson.resource', activity: 'common.activity' };

export default async function Offering({ params, searchParams }: Props) {
  const { format, t } = await speak();
  const { id } = await params;
  if (!scopeIdFormat.test(id)) notFound();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const view = await offeringView(settings, actor, id).catch(refusedAs(null));
  const live = liveProvider() !== null;
  if (!view) {
    return <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('learn.course')}</h1>
      <p>{t('learn.not_member')}</p><p><a href="/apprendre">{t('nav.my_courses')}</a></p></section></main>;
  }
  const { offering, version, modules, lessons, access, completed, dues, sessions, members, threads } = view;
  const back = `/apprendre/${offering.id}`;
  const teach = canTeach(offering);
  const due = new Map<string, Date>(dues.map(item => [item.lesson_id, item.due_at] as [string, Date]));
  const now = Date.now();
  const upcoming = sessions.filter(item => new Date(item.ends_at).getTime() > now);
  const past = sessions.filter(item => new Date(item.ends_at).getTime() <= now);
  const zone = offering.time_zone;
  const done = new Set(completed);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/apprendre">{t('nav.my_courses')}</a> › <span aria-current="page">{offering.title}</span></nav>
      <section className="studio-heading">
        <p className="eyebrow">{offering.course_code} · {offering.label} · {offering.role ? t(roleLabels[offering.role]) : t('learn.manage')}</p>
        <h1>{offering.title}</h1>
        <p>{t('learn.dates_line', { from: offering.starts_on, to: offering.ends_on, zone })}</p>
        {offering.role === 'learner' && lessons.length > 0 && (
          <div className="progress on-dark" aria-label={t('learn.progress')}>
            <span className="track"><i style={{ width: `${Math.round(100 * done.size / lessons.length)}%` }} /></span>
            {t('learn.progress_line', { done: done.size, total: lessons.length })}
          </div>
        )}
      </section>
      <Notice t={t} error={search.error} message={search.message} />

      <Panel title={t('learn.sessions')} id="seances">
        {upcoming.length === 0 ? <p>{t('learn.no_session')}</p> : upcoming.map(item => (
          <article key={item.id} className="session-card">
            <div>
              <h3>{item.title} {item.state === 'cancelled' && <Badge tone="danger">{t('learn.cancelled_lc')}</Badge>}
                {item.recording_planned && item.state !== 'cancelled' && <Badge tone="warn">{t('learn.recording_announced')}</Badge>}</h3>
              <p>{formatInZone(item.starts_at, zone)} → {format.time(item.ends_at, zone)}</p>
              {item.agenda && <p className="muted">{item.agenda}</p>}
              {item.cancel_reason && <p className="muted">Motif : {item.cancel_reason}</p>}
            </div>
            {item.state === 'scheduled' && (
              <div className="studio-actions">
                {item.recording_planned && offering.role && (
                  <>
                    <ActionForm inline action={`/api/v1/live/sessions/${item.id}/consent`} back={back} hidden={{ decision: 'granted' }}
                      submit={item.consent === 'granted' ? t('learn.recording_accepted') : t('learn.accept_recording')} />
                    <ActionForm inline action={`/api/v1/live/sessions/${item.id}/consent`} back={back} hidden={{ decision: 'refused' }}
                      submit={item.consent === 'refused' ? t('learn.recording_refused') : t('learn.refuse_recording')} />
                  </>
                )}
                {offering.role && <a className="action" href={`/apprendre/${offering.id}/salle/${item.id}`}>{t('learn.enter_room')}</a>}
                {offering.role && !live && <p className="muted">{t('learn.room_pending')}</p>}
              </div>
            )}
            {teach && item.state === 'scheduled' && (
              <div className="editor-grid">
                <Editor summary={t('learn.postpone')}>
                  <ActionForm action={`/api/v1/live/sessions/${item.id}/reschedule`} back={back} submit={t('learn.postpone_notify')}>
                    <label>{t('learn.new_start_in', { zone })}<input type="datetime-local" name="startsAt" required /></label>
                    <label>{t('common.duration_minutes')}<input type="number" name="durationMinutes" required min={5} max={720} defaultValue={90} /></label>
                    <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={500} /></label>
                  </ActionForm>
                </Editor>
                <Editor summary={t('common.cancel')}>
                  <ActionForm action={`/api/v1/live/sessions/${item.id}/cancel`} back={back} submit={t('learn.cancel_notify')}
                    confirm={t('learn.cancel_warning')}>
                    <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={500} /></label>
                  </ActionForm>
                </Editor>
                {!item.recording_planned && (
                  <ActionForm action={`/api/v1/live/sessions/${item.id}/recording`} back={back} submit={t('learn.announce_recording')}
                    confirm={t('learn.recording_help')}>
                    <label className="studio-wide">{t('learn.purpose')}<input name="reason" maxLength={500} /></label>
                  </ActionForm>
                )}
                <Editor summary={t('learn.share_document')}>
                  <ActionForm action={`/api/v1/live/sessions/${item.id}/resources`} back={back} submit={t('learn.share')}>
                    <label>{t('common.title')}<input name="title" required maxLength={200} /></label>
                    <label>{t('learn.https_address')}<input type="url" name="url" required maxLength={2000} /></label>
                  </ActionForm>
                </Editor>
              </div>
            )}
            {item.resources.length > 0 && <ul>{item.resources.map(resource => <li key={resource.url}><a href={resource.url} rel="noopener noreferrer">{resource.title}</a></li>)}</ul>}
            {teach && <p><a href={`/apprendre/${offering.id}/seances/${item.id}`}>{t('learn.attendance_history')}</a></p>}
          </article>
        ))}
        {teach && offering.state === 'open' && (
          <Editor summary={t('learn.plan_session')}>
            <ActionForm action={`/api/v1/live/offerings/${offering.id}/sessions`} back={back} submit={t('learn.plan_summon')}
              confirm={t('learn.plan_help')}>
              <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={200} /></label>
              <label>{t('learn.start_in', { zone })}<input type="datetime-local" name="startsAt" required /></label>
              <label>{t('common.duration_minutes')}<input type="number" name="durationMinutes" required min={5} max={720} defaultValue={90} /></label>
              <label className="studio-wide">{t('learn.agenda')}<textarea name="agenda" maxLength={4000} /></label>
              <label className="studio-checkbox"><input type="checkbox" name="recordingPlanned" /> {t('learn.announce_recording_check')}</label>
            </ActionForm>
          </Editor>
        )}
        {past.length > 0 && (
          <details className="studio-editor"><summary>{t('learn.past_sessions', { count: past.length })}</summary>
            <ul>{past.map(item => (
              <li key={item.id}>{item.title} · {formatInZone(item.starts_at, zone)}
                {item.state === 'cancelled' && <Badge tone="danger">{t('learn.cancelled_lc')}</Badge>}
                {item.replay_url && <> · <a href={item.replay_url} rel="noopener noreferrer">{t('learn.watch_replay')}</a></>}
                {teach && item.recording_planned && !item.replay_url && item.state === 'scheduled' && (
                  <ActionForm inline action={`/api/v1/live/sessions/${item.id}/replay`} back={back} submit={t('learn.publish_replay')}>
                    <label className="sr" htmlFor={'replay-' + item.id}>{t('learn.replay_address')}</label>
                    <input id={'replay-' + item.id} type="url" name="url" required placeholder="https://…" />
                  </ActionForm>
                )}
                {teach && <> · <a href={`/apprendre/${offering.id}/seances/${item.id}`}>{t('learn.attendance_lc')}</a></>}
              </li>
            ))}</ul>
          </details>
        )}
      </Panel>

      <Panel title={t('learn.path')} id="parcours">
        <details><summary>{t('studio.syllabus')}</summary>
          <p>{version.objectives}</p>
          {version.prerequisites && <p><strong>{t('learn.prerequisites')}</strong> {version.prerequisites}</p>}
          {version.methods && <p><strong>{t('learn.methods')}</strong> {version.methods}</p>}
          {version.bibliography && <p><strong>{t('learn.bibliography')}</strong> {version.bibliography}</p>}
        </details>
        {modules.map(module => (
          <section key={module.id} className="period">
            <h3>{module.ordinal}. {module.title} {module.access_mode === 'sequential' && <Badge tone="info">{t('learn.in_order')}</Badge>}</h3>
            <ol className="lesson-list">
              {lessons.filter(lesson => lesson.module_id === module.id).map(lesson => {
                const state = access[lesson.id];
                return (
                  <li key={lesson.id} className={done.has(lesson.id) ? 'done' : undefined}>
                    {state?.open ? <a href={`/apprendre/${offering.id}/lecon/${lesson.id}`}>{lesson.title}</a>
                      : <span aria-disabled="true">🔒 {lesson.title}</span>}
                    {' '}<Badge tone="muted">{t(kindLabels[lesson.kind])}</Badge>
                    {done.has(lesson.id) && <Badge tone="ok">{t('learn.done_f')}</Badge>}
                    {due.has(lesson.id) && <Badge tone="warn">{t('learn.due_on', { at: formatInZone(due.get(lesson.id)!, zone) })}</Badge>}
                    {!state?.open && <span className="muted"> {state && 'reason' in state && state.reason === 'condition' ? t('learn.after_required_lesson') : t('learn.after_earlier_lessons')}</span>}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        {teach && lessons.length > 0 && (
          <Editor summary={t('learn.set_deadline')}>
            <ActionForm action={`/api/v1/lms/offerings/${offering.id}/dues`} back={back} submit={t('common.save')}>
              <label>{t('learn.lesson_or_activity')}<select name="lessonId">{lessons.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
              <label>{t('learn.deadline_in', { zone })}<input type="datetime-local" name="dueAt" required /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('learn.forum')} id="forum">
        {threads.length === 0 ? <p>{t('learn.no_thread')}</p> : (
          <ul>{threads.map(thread => (
            <li key={thread.id}><a href={`/apprendre/${offering.id}/forum/${thread.id}`}>{thread.title}</a>
              <span className="muted"> · {thread.posts} message(s)</span>{thread.locked_at && <Badge tone="muted">{t('learn.locked_f')}</Badge>}</li>
          ))}</ul>
        )}
        {offering.role && offering.state === 'open' && (
          <Editor summary={t('learn.open_thread')}>
            <ActionForm action={`/api/v1/lms/offerings/${offering.id}/threads`} back={back} submit={t('common.publish')}>
              <label className="studio-wide">{t('learn.subject')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">{t('common.message')}<textarea name="body" required maxLength={10000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      {canModerate(offering) && (
        <Panel title={t('learn.participants')} id="participants">
          <Table label={t('learn.participants')} head={[t('common.person'), t('common.role'), t('common.action')]}>
            {members.map(member => (
              <tr key={member.account_id + member.role}>
                <td>{member.display_name ?? (t('acces.account') + ' ') + shortId(member.account_id)}</td><td>{t(roleLabels[member.role])}</td>
                <td>{offering.manage && <ActionForm inline action={`/api/v1/lms/offerings/${offering.id}/members`} back={back}
                  hidden={{ accountId: member.account_id, role: member.role, remove: 'true' }} submit={t('common.remove')} />}</td>
              </tr>
            ))}
          </Table>
          {offering.manage && offering.state === 'open' && (
            <Editor summary={t('learn.add_participant')}>
              <ActionForm action={`/api/v1/lms/offerings/${offering.id}/members`} back={back} submit={t('act.enrol')}>
                <label>{t('learn.account_id')}<input name="accountId" required pattern="[0-9a-fA-F\-]{36}" /></label>
                <label>{t('common.role')}<select name="role">{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                <label className="studio-wide">{t('learn.shown_name')}<input name="displayName" maxLength={160} /></label>
              </ActionForm>
            </Editor>
          )}
          {offering.manage && offering.state === 'open' && (
            <ActionForm action={`/api/v1/lms/offerings/${offering.id}/close`} back={back} submit={t('learn.close_offering')}
              confirm={t('learn.close_warning')} />
          )}
        </Panel>
      )}
    </main>
  );
}
