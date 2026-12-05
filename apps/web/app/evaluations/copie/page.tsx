import type { Metadata } from 'next';
import { autoKinds, kindKeys } from '@unoa/domain/assessment';
import { copyDetails } from '@/lib/assessments/store';
import { Markup } from '@/lib/lms/markup';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';
import { Crumbs, Notice } from '@/lib/i18n/ui';
import { ActionForm, Badge, Hidden, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('copy.title') };
}

const api = '/api/v1/ass/';
const roundKeys: Record<string, Key> = { first: 'copy.round.first', second: 'copy.round.second', moderation: 'copy.round.moderation' };
const caseKeys: Record<string, Key> = {
  open: 'copy.case.open', answered: 'copy.case.answered', dismissed: 'copy.case.dismissed', sanctioned: 'copy.case.sanctioned',
};

const shown = (value: unknown, choices: string[]) => {
  if (value === undefined || value === null || value === '') return '—';
  if (Array.isArray(value)) return value.map(item => typeof item === 'number' && choices[item] !== undefined ? choices[item] : String(item)).join(' · ');
  return typeof value === 'number' || /^\d+$/.test(String(value)) ? choices[Number(value)] ?? String(value) : String(value);
};

export default async function Copie({ searchParams }: { searchParams: Promise<{ id?: string; error?: string; message?: string }> }) {
  const { settings, actor } = await learner();
  const [search, { t, format }] = await Promise.all([searchParams, speak()]);
  const when = (value: Date | string | null) => value ? format.date(value, 'UTC', 'short') : '—';
  const questionKind = (kind: string) => t(kindKeys[kind as keyof typeof kindKeys] as Key);
  const data = search.id ? await copyDetails(settings, actor, search.id).catch(refusedAs(null)) : null;
  if (!data) {
    return (
      <main id="contenu" className="studio">
        <Crumbs t={t} trail={[{ href: '/evaluations', label: t('assess.title') }]} current={t('copy.title')} />
        <section className="studio-heading"><h1>{t('copy.title')}</h1></section>
        <p className="studio-notice" role="alert">{t('copy.not_found')}</p>
      </main>
    );
  }
  const { attempt, assessment, subject } = data;
  const back = `/evaluations/copie?id=${attempt.id}`;
  const editing = data.own && attempt.state === 'in_progress';
  const answers = attempt.answers as Record<string, unknown>;
  const manual = subject.filter(item => !autoKinds.includes(item.kind));
  const grading = data.staff && attempt.state === 'submitted' && data.pending && (data.pending === 'moderation' ? data.access.moderate : data.access.grade);
  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} current={t('copy.title')}
        trail={[{ href: '/evaluations', label: t('assess.title') },
          ...(data.staff ? [{ href: `/evaluations/gestion?offre=${assessment.offering_id}`, label: data.access.course }] : [])]} />
      <section className="studio-heading"><p className="eyebrow">
        {t('copy.eyebrow', { course: data.access.course, number: attempt.number })}
        {attempt.team_label ? ' · ' + t('copy.team', { team: attempt.team_label }) : ''}</p>
        <h1>{assessment.title}</h1>
        {data.staff && <p>{t('copy.of', { name: attempt.name })}</p>}
        {assessment.instructions && <p>{assessment.instructions}</p>}</section>
      <Notice t={t} error={search.error} message={search.message}  />
      <Panel title={t('copy.state')} id="etat">
        <ul>
          <li>{t('copy.started', { start: when(attempt.started_at), deadline: when(attempt.deadline) })}</li>
          {attempt.saved_at && <li>{t('copy.last_save', { date: when(attempt.saved_at) })}</li>}
          {attempt.state === 'submitted'
            ? <li><Badge tone="ok">{t('copy.submitted')}</Badge> {t('copy.submitted_line', { date: when(attempt.submitted_at) })} <code>{attempt.receipt}</code></li>
            : <li><Badge tone="warn">{t('copy.running')}</Badge> — {t('copy.save_often')}</li>}
          {attempt.state === 'submitted' && <li>{t('copy.mark')} {data.sanctioned ? <Badge tone="danger">{t('copy.sanctioned')}</Badge> : data.underReview ? t('copy.under_review')
            : data.mark !== null ? <strong>{format.number(data.mark)} / {format.number(data.maximum)}</strong> : t('copy.grading')}</li>}
        </ul>
      </Panel>

      {editing ? (
        <Panel title={t('copy.my_answers')} id="reponses">
          <form method="post" action={api + 'save'} className="studio-form">
            <Hidden values={{ return: back, attemptId: attempt.id, answersForm: '1' }} />
            {subject.map((question, index) => (
              <fieldset key={question.id} className="studio-wide">
                <legend>{t('copy.question_legend', { number: index + 1, points: question.points, kind: questionKind(question.kind) })}</legend>
                <p>{question.prompt}</p>
                {question.kind === 'single' && question.choices.map((choice, position) => (
                  <label key={position} className="studio-check"><input type="radio" name={`q.${question.id}`} value={position} defaultChecked={String(answers[question.id]) === String(position)} /> {choice}</label>))}
                {question.kind === 'multiple' && question.choices.map((choice, position) => (
                  <label key={position} className="studio-check"><input type="checkbox" name={`q.${question.id}.${position}`} defaultChecked={Array.isArray(answers[question.id]) && (answers[question.id] as number[]).map(Number).includes(position)} /> {choice}</label>))}
                {question.kind === 'matching' && question.choices.map((left, position) => (
                  <label key={position}>{left}<select name={`q.${question.id}.${position}`} defaultValue={Array.isArray(answers[question.id]) ? String((answers[question.id] as string[])[position] ?? '') : ''}>
                    <option value="">—</option>{(question.options ?? []).map(option => <option key={option} value={option}>{option}</option>)}</select></label>))}
                {question.kind === 'numeric' && <label>{t('copy.value')}<input name={`q.${question.id}`} inputMode="decimal" defaultValue={String(answers[question.id] ?? '')} /></label>}
                {question.kind === 'text' && <label className="studio-wide">{t('copy.written')}<textarea name={`q.${question.id}`} rows={6} defaultValue={String(answers[question.id] ?? '')} /></label>}
                {question.kind === 'code' && <label className="studio-wide">{t('copy.code')}<textarea name={`q.${question.id}`} rows={8} spellCheck={false} className="code" defaultValue={String(answers[question.id] ?? '')} /></label>}
                {question.kind === 'file' && <p className="muted">{data.files.filter(file => file.question_id === question.id)
                  .map(file => t('copy.file_line', { filename: file.filename, digest: file.sha256.slice(0, 12) })).join(', ') || t('copy.file_none')} {t('copy.file_drop')}</p>}
              </fieldset>
            ))}
            <div className="studio-wide studio-actions">
              <button className="secondary" type="submit">{t('copy.save_draft')}</button>
              <button className="action" type="submit" formAction={api + 'submit'}>{t('copy.submit')}</button>
            </div>
          </form>
          {subject.filter(question => question.kind === 'file').map(question => (
            <form key={question.id} method="post" action={api + 'files'} encType="multipart/form-data" className="studio-inline">
              <Hidden values={{ return: back, attemptId: attempt.id, questionId: question.id }} />
              <input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg" aria-label={t('copy.file_for', { prompt: question.prompt.slice(0, 60) })} />
              <button className="secondary" type="submit">{t('copy.upload')}</button>
            </form>
          ))}
        </Panel>
      ) : (
        <Panel title={t('copy.answers')} id="reponses">
          <Table label={t('copy.table')} head={data.staff
            ? [t('copy.col.question'), t('copy.col.answer'), t('copy.col.expected'), t('copy.col.auto'), t('copy.col.scale')]
            : [t('copy.col.question'), t('copy.col.answer'), t('copy.col.auto'), t('copy.col.scale')]}>
            {subject.map(question => <tr key={question.id}><td>{question.prompt}</td>
              <td>{question.kind === 'file' ? data.files.filter(file => file.question_id === question.id).map(file => <a key={file.id} href={`${api}files/${file.id}`}>{file.filename}</a>)
                : question.kind === 'code' ? <pre>{String(answers[question.id] ?? '—')}</pre> : shown(answers[question.id], question.kind === 'matching' ? [] : question.choices)}</td>
              {data.staff && <td>{question.answer === null || question.answer === undefined ? t('copy.human') : shown(question.answer as unknown, question.choices)}</td>}
              <td>{question.auto ?? '—'}</td><td>{question.points}</td></tr>)}
          </Table>
          {data.gradings.length > 0 && <>
            <h3>{t('copy.gradings')}</h3>
            <ul>{data.gradings.map(item => <li key={item.round}><strong>{t(roundKeys[item.round])}</strong> : {format.number(Number(item.total))} / {format.number(data.maximum)}{'grader' in item && item.grader ? ` — ${item.grader}` : ''}
              {item.feedback && <p>{item.feedback}</p>}
              {item.feedback_asset_id && <p><a className="secondary" href={`/api/v1/lms/files/${item.feedback_asset_id}`} rel="noopener noreferrer">
                {item.feedback_kind === 'video' ? t('copy.watch') : item.feedback_kind === 'audio' ? t('copy.listen') : t('copy.open_feedback')} : {item.feedback_title}</a></p>}</li>)}</ul>
          </>}
        </Panel>
      )}

      {grading && (
        <Panel title={t(roundKeys[data.pending!])} id="corriger">
          <ActionForm action={api + 'grade'} back={back} hidden={{ attemptId: attempt.id, round: data.pending! }} submit={t('copy.save_grading')}>
            <p className="studio-wide studio-help">{t('copy.grading_help', { auto: attempt.auto_score ?? 0 })}</p>
            {manual.map(question => <label key={question.id}>{t('copy.out_of', { label: question.prompt.slice(0, 80), points: question.points })}<input name={`s.${question.id}`} inputMode="decimal" defaultValue="0" /></label>)}
            {assessment.rubric.map((row, index) => <label key={index}>{t('copy.out_of', { label: row.criterion, points: row.points })}<input name={`c.${index}`} inputMode="decimal" defaultValue="0" /></label>)}
            <label className="studio-wide">{t('copy.comment')}<textarea name="feedback" rows={4} maxLength={8000} /></label>
            <label className="studio-wide">{t('copy.feedback_file')}<input name="feedbackAssetId" maxLength={40} placeholder={t('copy.file_id')} /></label>
          </ActionForm>
        </Panel>
      )}

      {data.solutions.length > 0 && (
        <Panel title={t('copy.solution')} id="corrige">
          {data.solutions.map(solution => (
            <section key={solution.id} className="studio-panel">
              <h3>{solution.title}</h3>
              {solution.body && <Markup source={solution.body} />}
              {solution.asset_id && (solution.asset_kind === 'video'
                ? <video className="player" controls preload="metadata" src={`/api/v1/lms/files/${solution.asset_id}`} aria-label={solution.title} />
                : solution.asset_kind === 'audio'
                  ? <audio controls preload="metadata" src={`/api/v1/lms/files/${solution.asset_id}`} aria-label={solution.title} />
                  : solution.asset_format === 'pdf'
                    ? <object className="document-frame" data={`/api/v1/lms/files/${solution.asset_id}`} type="application/pdf" aria-label={solution.title}>
                        <p><a href={`/api/v1/lms/files/${solution.asset_id}`}>{t('copy.open_solution')}</a></p></object>
                    : <p><a className="secondary" href={`/api/v1/lms/files/${solution.asset_id}`} rel="noopener noreferrer">{t('copy.open_named', { title: solution.asset_title })}</a></p>)}
            </section>
          ))}
        </Panel>
      )}

      {(data.cases.length > 0 || (data.staff && attempt.state === 'submitted')) && (
        <Panel title={t('copy.fraud')} id="fraude">
          {data.cases.map(item => (
            <section key={item.id} className="studio-panel">
              <p><Badge tone={item.state === 'sanctioned' ? 'danger' : item.state === 'dismissed' ? 'muted' : 'warn'}>{t(caseKeys[item.state])}</Badge> — {t('copy.reported_on', { date: when(item.reported_at) })}</p>
              <p><strong>{t('copy.motive')}</strong> {item.reason}</p>
              {item.learner_response && <p><strong>{t('copy.learner_observations')}</strong> {item.learner_response}</p>}
              {item.decision && <p><strong>{t('copy.decision')}</strong> {item.decision}</p>}
              {data.own && item.state === 'open' && (
                <ActionForm action={api + 'respond'} back={back} hidden={{ caseId: item.id }} submit={t('copy.send_observations')}>
                  <label className="studio-wide">{t('copy.your_observations')}<textarea name="response" required maxLength={4000} /></label>
                </ActionForm>
              )}
              {data.staff && data.access.integrity && ['open', 'answered'].includes(item.state) && (
                <ActionForm action={api + 'decide'} back={back} hidden={{ caseId: item.id }} submit={t('copy.decide')}>
                  <label>{t('copy.outcome')}<select name="outcome"><option value="dismissed">{t('copy.dismiss')}</option><option value="sanctioned">{t('copy.sanction')}</option></select></label>
                  {item.state === 'open' && <label className="studio-check"><input type="checkbox" name="noResponse" /> {t('copy.no_response')}</label>}
                  <label className="studio-wide">{t('copy.motivation')}<textarea name="decision" required maxLength={4000} /></label>
                </ActionForm>
              )}
            </section>
          ))}
          {data.staff && data.access.grade && attempt.state === 'submitted' && (
            <ActionForm action={api + 'report'} back={back} hidden={{ attemptId: attempt.id }} submit={t('copy.report')}>
              <label className="studio-wide">{t('copy.report_reason')}<textarea name="reason" required maxLength={4000} /></label>
            </ActionForm>
          )}
        </Panel>
      )}
    </main>
  );
}
