import type { Metadata } from 'next';
import { myOfferings } from '@/lib/lms/offerings';
import { studentDashboard } from '@/lib/students/dashboard';
import { assessmentKindKeys } from '@/lib/assessments/store';
import { notifications } from '@/lib/notifications/store';
import { speak } from '@/lib/i18n/locale';
import { Crumbs, Notice } from '@/lib/i18n/ui';
import { ActionForm, Badge, Panel } from '../administration/forms';
import { learner } from './session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('learn.title') };
}

const lessonKeys = {
  page: 'lesson.page', video: 'lesson.video', audio: 'lesson.audio',
  document: 'lesson.document', link: 'lesson.link', activity: 'lesson.activity',
} as const;

export default async function Apprendre({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { settings, actor } = await learner();
  const [search, voice] = await Promise.all([searchParams, speak()]);
  const { t, tn, format } = voice;
  const [offerings, inbox, board] = await Promise.all([
    myOfferings(settings, actor), notifications(settings, actor), studentDashboard(settings, actor),
  ]);
  const figures = board.figures;
  const teaching = offerings.filter(item => item.role !== 'learner');
  const kindOf = (kind: string) => t(lessonKeys[kind as keyof typeof lessonKeys] ?? 'lesson.activity');
  const roleOf = (role: string) => t(role === 'teacher' ? 'role.teacher' : role === 'tutor' ? 'role.tutor' : 'role.learner');
  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} trail={[{ href: '/espace', label: t('nav.my_space') }]} current={t('learn.title')} />
      <section className="studio-heading"><p className="eyebrow">{t('learn.eyebrow')}</p><h1>{t('learn.title')}</h1>
        <p>{t('learn.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message}  />

      {board.offerings.length > 0 && (
        <ul className="admin-grid figures">
          <li><strong>{figures.courses}</strong><span className="muted">{t('learn.figure.courses')}</span></li>
          <li><strong>{figures.progress === null ? '—' : format.percent(figures.progress / 100)}</strong><span className="muted">{t('learn.figure.progress')}</span></li>
          <li><strong>{figures.toDo}</strong><span className="muted">{t('learn.figure.todo')}</span></li>
          <li><strong>{figures.late}</strong><span className="muted">{t('learn.figure.late')}</span></li>
          <li><strong>{figures.sessions}</strong><span className="muted">{tn('learn.figure.sessions', figures.sessions)}</span></li>
        </ul>
      )}

      {board.resume.length > 0 && (
        <Panel title={t('learn.resume')} id="reprendre">
          <ul className="program-grid">
            {board.resume.map(item => (
              <li key={item.offering_id} className="program-card">
                <p className="eyebrow">{item.course} · {item.offering}</p>
                <h3>{item.title}</h3>
                <p className="muted">{t('learn.next_step', { kind: kindOf(item.kind) })}</p>
                <a className="action" href={`/apprendre/${item.offering_id}/lecon/${item.lesson_id}`}>{t('learn.resume_here')}</a>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {(board.late.length > 0 || board.dues.length > 0 || board.toDo.length > 0) && (
        <Panel title={t('learn.todo')} id="afaire" actions={<a className="secondary" href="/calendrier">{t('learn.my_calendar')}</a>}>
          <ul className="todo">
            {board.late.map(item => (
              <li key={'r' + item.lesson_id}><Badge tone="danger">{t('learn.late')}</Badge>{' '}
                <a href={`/apprendre/${item.offering_id}/lecon/${item.lesson_id}`}>{item.title}</a>
                <span className="muted"> — {t('learn.due_on', { offering: item.offering, date: format.date(item.due_at, item.time_zone) })}</span></li>
            ))}
            {board.toDo.map(item => (
              <li key={'e' + item.id}><Badge tone="warn">{t(assessmentKindKeys[item.kind] ?? 'assess.kind.quiz')}</Badge>{' '}
                <a href="/evaluations">{item.title}</a>
                <span className="muted"> — {t('learn.hand_in_before', { offering: item.offering, date: format.date(item.closes_at, item.time_zone) })}</span></li>
            ))}
            {board.dues.map(item => (
              <li key={'d' + item.lesson_id}><Badge tone="info">{t('learn.lesson')}</Badge>{' '}
                <a href={`/apprendre/${item.offering_id}/lecon/${item.lesson_id}`}>{item.title}</a>
                <span className="muted"> — {t('learn.for_date', { offering: item.offering, date: format.date(item.due_at, item.time_zone) })}</span></li>
            ))}
          </ul>
        </Panel>
      )}

      {board.sessions.length > 0 && (
        <Panel title={t('learn.next_sessions')} id="seances">
          <ul>{board.sessions.map(item => (
            <li key={item.id}><strong>{item.title}</strong> — {item.offering} · {format.date(item.starts_at, item.time_zone)}{' '}
              <a className="secondary" href={`/apprendre/${item.offering_id}/salle/${item.id}`}>{t('learn.enter_room')}</a></li>
          ))}</ul>
        </Panel>
      )}

      <Panel title={t('learn.cohorts')} id="promotions">
        {offerings.length === 0 ? <p className="card-note">{t('learn.no_offering')}</p> : (
          <ul className="program-grid">
            {offerings.map(item => (
              <li key={item.id} className="program-card">
                <p className="eyebrow">{roleOf(item.role)} · {item.label}</p>
                <h3><a href={`/apprendre/${item.id}`}>{item.title}</a></h3>
                {item.role === 'learner' && item.lessons > 0 && (
                  <div className="progress" aria-label={t('learn.progress', { done: item.progress, total: item.lessons })}>
                    <span className="track"><i style={{ width: `${Math.round(100 * item.progress / item.lessons)}%` }} /></span>
                    {item.progress}/{item.lessons}
                  </div>
                )}
                <p className="muted">{item.next_session
                  ? t('learn.next_session', { date: format.date(item.next_session, item.time_zone) })
                  : t('learn.no_session')}</p>
                {item.state !== 'open' && <Badge tone="muted">{t('learn.offering_closed')}</Badge>}
              </li>
            ))}
          </ul>
        )}
        {teaching.length > 0 && (
          <p className="studio-help">{tn('learn.teaching_hint', teaching.length)}{' '}
            <a href="/enseignement">{t('nav.teaching_studio')}</a></p>
        )}
      </Panel>

      {board.marks.length > 0 && (
        <Panel title={t('learn.marks')} id="notes">
          <ul>{board.marks.map(item => (
            <li key={item.attempt_id + item.created_at.toString()}>{item.title} — {item.offering} : <strong>{format.number(Number(item.total))}</strong>{' '}
              <a href={`/evaluations/copie?id=${item.attempt_id}`}>{t('learn.see_copy')}</a></li>
          ))}</ul>
        </Panel>
      )}

      <Panel title={t('learn.notifications')} id="notifications">
        {inbox.length === 0 ? <p>{t('learn.no_notification')}</p> : (
          <ul className="inbox">
            {inbox.map(item => (
              <li key={item.id} className={item.read_at ? 'read' : undefined}>
                <strong>{item.link ? <a href={item.link}>{item.title}</a> : item.title}</strong>
                {item.body && <p>{item.body}</p>}
                <span className="muted">{format.date(item.created_at, 'UTC', 'short')}</span>
                {!item.read_at && <ActionForm inline action={`/api/v1/lms/notifications/${item.id}/read`} back="/apprendre" submit={t('learn.mark_read')} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </main>
  );
}
