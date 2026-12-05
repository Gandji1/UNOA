import type { Metadata } from 'next';
import { kindKeys } from '@unoa/domain/assessment';
import type { Key } from '@unoa/domain/i18n';
import { Markup } from '@/lib/lms/markup';
import { assessmentKindKeys, offeringAssessments, solutionVisibilityKeys } from '@/lib/assessments/store';
import { speak } from '@/lib/i18n/locale';
import { Crumbs, Notice } from '@/lib/i18n/ui';
import { ActionForm, Badge, Editor, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('manage.title') };
}

const api = '/api/v1/ass/';
const stateKeys: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info']> = {
  draft: ['manage.state.draft', 'warn'], published: ['manage.state.published', 'ok'], closed: ['manage.state.closed', 'muted'],
};
const roundKeys: Record<string, Key> = {
  first: 'manage.round.first', second: 'manage.round.second', moderation: 'manage.round.moderation',
};
const caseKeys: Record<string, Key> = {
  open: 'manage.case.open', answered: 'manage.case.answered', dismissed: 'manage.case.dismissed', sanctioned: 'manage.case.sanctioned',
};

export default async function Gestion({ searchParams }: { searchParams: Promise<{ offre?: string; error?: string; message?: string }> }) {
  const { settings, actor } = await learner();
  const [search, { t, tn, format }] = await Promise.all([searchParams, speak()]);
  const data = search.offre ? await offeringAssessments(settings, actor, search.offre).catch(refusedAs(null)) : null;
  const when = (value: Date | string | null) => value ? format.date(value, 'UTC', 'short') : '—';
  if (!data) {
    return (
      <main id="contenu" className="studio">
        <Crumbs t={t} trail={[{ href: '/evaluations', label: t('assess.title') }]} current={t('manage.crumb')} />
        <section className="studio-heading"><h1>{t('manage.title')}</h1></section>
        <p className="studio-notice" role="alert">{t('manage.pick')}</p>
      </main>
    );
  }
  const back = `/evaluations/gestion?offre=${data.access.offeringId}`;
  const hidden = { offeringId: data.access.offeringId };
  const can = data.access;
  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} trail={[{ href: '/evaluations', label: t('assess.title') }]} current={data.access.course} />
      <section className="studio-heading">
        <p className="eyebrow">{t('manage.zone', { label: data.access.label, zone: data.access.timeZone })}</p>
        <h1>{t('manage.heading', { course: data.access.course })}</h1>
        <p>{t('manage.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message}  />

      <Panel title={t('manage.banks')} id="banques">
        {can.author && (
          <ActionForm action={api + 'banks'} back={back} hidden={hidden} submit={t('manage.bank_create')}>
            <label>{t('manage.bank_title')}<input name="title" required maxLength={200} /></label>
          </ActionForm>
        )}
        {data.banks.length === 0 ? <p>{t('manage.bank_none')}</p> : data.banks.map(bank => {
          const questions = data.questions.filter(item => item.bank_id === bank.id);
          return (
            <section key={bank.id} className="studio-panel">
              <h3>{bank.title} <Badge tone="muted">{tn('manage.questions', questions.length)}</Badge></h3>
              {questions.length > 0 && (
                <Table label={t('manage.bank_questions', { bank: bank.title })}
                  head={[t('manage.col.prompt'), t('manage.col.kind'), t('manage.col.points'), t('manage.col.version'), '']}>
                  {questions.map(item => <tr key={item.id}><td>{item.prompt}{item.choices.length > 0 && <p className="muted">{item.choices.join(' · ')}</p>}</td>
                    <td>{t(kindKeys[item.kind] as Key)}</td><td>{format.number(Number(item.points))}</td><td>v{item.version}</td>
                    <td>{can.author && <>
                      <Editor summary={t('manage.new_version')}>
                        <ActionForm action={api + 'revise'} back={back} hidden={{ ...hidden, questionId: item.id }} submit={t('manage.save_version')}>
                          <label className="studio-wide">{t('manage.col.prompt')}<textarea name="prompt" required maxLength={6000} defaultValue={item.prompt} /></label>
                          <label className="studio-wide">{t('manage.answers')}<textarea name="source" rows={4} defaultValue={sourceOf(item.kind, item.choices, item.answer)} /></label>
                          <label>{t('manage.col.points')}<input name="points" required inputMode="decimal" defaultValue={Number(item.points)} /></label>
                        </ActionForm>
                      </Editor>
                      <ActionForm inline action={api + 'retire'} back={back} hidden={{ ...hidden, questionId: item.id }} submit={t('manage.retire')} />
                    </>}</td></tr>)}
                </Table>
              )}
              {can.author && (
                <Editor summary={t('manage.add_question')}>
                  <ActionForm action={api + 'questions'} back={back} hidden={{ ...hidden, bankId: bank.id }} submit={t('manage.add_question_submit')}>
                    <label>{t('manage.col.kind')}<select name="kind">
                      {Object.entries(kindKeys).map(([value, key]) => <option key={value} value={value}>{t(key as Key)}</option>)}</select></label>
                    <label>{t('manage.col.points')}<input name="points" required inputMode="decimal" defaultValue="1" /></label>
                    <label className="studio-wide">{t('manage.col.prompt')}<textarea name="prompt" required maxLength={6000} /></label>
                    <label className="studio-wide">{t('manage.answers')}<textarea name="source" rows={4} /></label>
                    <p className="studio-wide studio-help">{t('manage.answer_help')}</p>
                    <label className="studio-wide">{t('manage.keywords')}<input name="tags" maxLength={200} /></label>
                  </ActionForm>
                </Editor>
              )}
            </section>
          );
        })}
      </Panel>

      <Panel title={t('manage.papers')} id="epreuves">
        {can.author && (
          <Editor summary={t('manage.paper_create')}>
            <ActionForm action={api + 'assessments'} back={back} hidden={hidden} submit={t('manage.paper_create_submit')}>
              <label>{t('common.title')}<input name="title" required maxLength={200} /></label>
              <label>{t('manage.col.kind')}<select name="kind">
                {Object.entries(assessmentKindKeys).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}</select></label>
              <label>{t('manage.opens')}<input type="datetime-local" name="opensAt" required /></label>
              <label>{t('manage.closes')}<input type="datetime-local" name="closesAt" required /></label>
              <label>{t('manage.duration_minutes')}<input name="durationMinutes" inputMode="numeric" /></label>
              <label>{t('manage.attempts_allowed')}<input name="attemptsAllowed" inputMode="numeric" defaultValue="1" /></label>
              <label>{t('manage.draw')}<input name="drawCount" inputMode="numeric" /></label>
              <label className="studio-check"><input type="checkbox" name="team" /> {t('manage.team_work')}</label>
              <label className="studio-check"><input type="checkbox" name="doubleGrading" /> {t('manage.double_grading')}</label>
              <label className="studio-wide">{t('manage.instructions')}<textarea name="instructions" maxLength={6000} /></label>
              <label className="studio-wide">{t('manage.rubric')}<textarea name="rubric" rows={3} /></label>
            </ActionForm>
          </Editor>
        )}
        {data.assessments.length === 0 ? <p>{t('manage.paper_none')}</p> : data.assessments.map(item => {
          const subject = data.subject.filter(link => link.assessment_id === item.id);
          const copies = data.copies.filter(copy => copy.assessment_id === item.id);
          const available = data.questions.filter(question => !subject.some(link => link.question_id === question.id));
          const [stateKey, tone] = stateKeys[item.state];
          return (
            <section key={item.id} className="studio-panel">
              <h3>{item.title} <Badge tone={tone}>{t(stateKey)}</Badge> <Badge tone="info">{t(assessmentKindKeys[item.kind] ?? 'assess.kind.quiz')}</Badge>
                {item.team && <> <Badge tone="muted">{t('assess.team')}</Badge></>}
                {item.double_grading && <> <Badge tone="muted">{t('manage.double_grading')}</Badge></>}</h3>
              <p className="muted">{when(item.opens_at)} → {when(item.closes_at)}
                {item.duration_minutes ? ` · ${t('assess.duration', { minutes: item.duration_minutes })}` : ''}
                {' · '}{tn('manage.attempts_count', item.attempts_allowed)}
                {item.draw_count ? ' · ' + tn('manage.draw_of', item.draw_count) : ''}
                {item.rubric.length ? ' · ' + t('manage.rubric_shown', { detail: item.rubric.map(row => `${row.criterion} (${row.points})`).join(', ') }) : ''}</p>
              <h4>{t('manage.subject', { count: tn('manage.questions', subject.length) })}</h4>
              <ol>{subject.map(link => <li key={link.question_id}>{link.prompt}
                <span className="muted"> — {t(kindKeys[link.kind as keyof typeof kindKeys] as Key)}, {format.number(Number(link.points))} pt, v{link.version}</span>
                {can.author && item.state === 'draft' && <ActionForm inline action={api + 'remove-question'} back={back}
                  hidden={{ ...hidden, assessmentId: item.id, questionId: link.question_id }} submit={t('manage.remove_from_subject')} />}</li>)}</ol>
              {can.author && item.state === 'draft' && available.length > 0 && (
                <ActionForm inline action={api + 'add-question'} back={back} hidden={{ ...hidden, assessmentId: item.id }} submit={t('manage.add_to_subject')}>
                  <label>{t('manage.question')}<select name="questionId">{available.map(question => <option key={question.id} value={question.id}>{question.prompt.slice(0, 80)}</option>)}</select></label>
                </ActionForm>
              )}
              <h4>{t('manage.solution')}</h4>
              {(data.solutions.find(entry => entry.assessmentId === item.id)?.items ?? []).map(solution => (
                <div key={solution.id} className="studio-panel">
                  <p><strong>{solution.title}</strong> {solution.published_at
                    ? <Badge tone="ok">{t('manage.published')}</Badge>
                    : <Badge tone="warn">{t('manage.not_published')}</Badge>}{' '}
                    <span className="muted">· {t(solutionVisibilityKeys[solution.visibility] ?? 'assess.visibility.after_grading')}</span></p>
                  {solution.body && <Markup source={solution.body} />}
                  {solution.asset_id && <p><a className="secondary" href={`/api/v1/lms/files/${solution.asset_id}`} rel="noopener noreferrer">
                    {solution.asset_kind === 'video' ? t('manage.watch_solution') : solution.asset_kind === 'audio' ? t('manage.listen_solution') : t('common.open')} : {solution.asset_title}</a></p>}
                  {can.author && !solution.published_at && (
                    <div className="studio-actions">
                      <ActionForm inline action={api + 'publish-solution'} back={back} hidden={{ ...hidden, solutionId: solution.id }}
                        submit={t('manage.publish_solution')} confirm={t('manage.publish_solution_confirm')} />
                    </div>
                  )}
                </div>
              ))}
              {can.author && (
                <Editor summary={t('manage.write_solution')}>
                  <ActionForm action={api + 'solutions'} back={back} hidden={{ ...hidden, assessmentId: item.id }} submit={t('manage.save_solution')}>
                    <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={200}
                      defaultValue={t('manage.solution_title', { title: item.title })} /></label>
                    <label>{t('manage.visibility')}<select name="visibility" defaultValue="after_grading">
                      {Object.entries(solutionVisibilityKeys).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}</select></label>
                    <label>{t('manage.library_file')}<select name="assetId" defaultValue=""><option value="">{t('manage.no_file')}</option>
                      {data.library.map(file => <option key={file.id} value={file.id}>{file.title} ({file.format})</option>)}</select></label>
                    <label className="studio-wide">{t('manage.solution_body')}<textarea name="body" rows={5} maxLength={60000} /></label>
                  </ActionForm>
                </Editor>
              )}
              {can.author && <div className="studio-actions">
                {item.state === 'draft' && <ActionForm inline action={api + 'publish'} back={back} hidden={{ ...hidden, assessmentId: item.id }} submit={t('manage.publish_frozen')} />}
                {item.state === 'published' && <ActionForm inline action={api + t('state.closed_lc')} back={back} hidden={{ ...hidden, assessmentId: item.id }} submit={t('manage.close_paper')} />}
                <a className="secondary" href={`${api}archive/${item.id}`}>{t('manage.archive')}</a>
              </div>}
              {can.author && (
                <Editor summary={t('manage.accommodation')}>
                  <ActionForm action={api + 'accommodations'} back={back} hidden={{ ...hidden, assessmentId: item.id }} submit={t('manage.save_accommodation')}>
                    <label>{t('manage.learner')}<select name="accountId">{data.learners.map(person => <option key={person.account_id} value={person.account_id}>{person.name ?? person.account_id.slice(0, 8)}</option>)}</select></label>
                    <label>{t('manage.extra_minutes')}<input name="extraMinutes" inputMode="numeric" /></label>
                    <label>{t('manage.extra_days')}<input name="extraDays" inputMode="numeric" /></label>
                    <label className="studio-wide">{t('manage.reason')}<textarea name="reason" required maxLength={1000} /></label>
                  </ActionForm>
                </Editor>
              )}
              {data.accommodations.filter(row => row.assessment_id === item.id).map(row => (
                <p key={row.name} className="muted">{t('manage.accommodation_line', {
                  name: row.name, minutes: row.extra_minutes, days: row.extra_days, reason: row.reason,
                })}</p>
              ))}
              <h4>{t('manage.copies', { count: copies.length })}</h4>
              {copies.length > 0 && (
                <Table label={t('manage.copies_of', { title: item.title })}
                  head={[t('manage.learner'), t('manage.col.submitted'), t('manage.col.receipt'), t('manage.col.auto'), t('manage.col.gradings'), '']}>
                  {copies.map(copy => <tr key={copy.id}><td>{copy.name}{copy.team_label ? ' · ' + copy.team_label : ''}</td><td>{when(copy.submitted_at)}</td>
                    <td><code>{copy.receipt.slice(0, 12)}</code></td><td>{copy.auto_score ?? '—'}</td>
                    <td>{copy.rounds.map(name => t(roundKeys[name])).join(', ') || t('manage.to_grade')}
                      {copy.open_cases > 0 && <> <Badge tone="danger">{t('manage.case_badge')}</Badge></>}</td>
                    <td><a href={`/evaluations/copie?id=${copy.id}`}>{t('manage.open_copy')}</a></td></tr>)}
                </Table>
              )}
            </section>
          );
        })}
      </Panel>

      <Panel title={t('manage.fraud')} id="fraude">
        {data.cases.length === 0 ? <p>{t('manage.fraud_none')}</p> : (
          <Table label={t('manage.fraud_table')}
            head={[t('manage.col.paper'), t('manage.learner'), t('manage.col.motive'), t('manage.col.observations'), t('common.state'), '']}>
            {data.cases.map(item => <tr key={item.id}><td>{item.title}</td><td>{item.name}</td><td>{item.reason}</td><td>{item.learner_response ?? '—'}</td>
              <td>{t(caseKeys[item.state])}{item.decision ? ' — ' + item.decision : ''}</td>
              <td><a href={`/evaluations/copie?id=${item.attempt_id}`}>{t('manage.copy')}</a></td></tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}

function sourceOf(kind: string, choices: string[], answer: unknown) {
  if (kind === 'single' || kind === 'multiple') return choices.map((choice, index) => ((answer as number[]).includes(index) ? '*' : '') + choice).join('\n');
  if (kind === 'matching') return choices.map((left, index) => `${left} = ${(answer as string[])[index]}`).join('\n');
  if (kind === 'numeric') { const value = answer as { value: number; tolerance: number }; return value.tolerance ? `${value.value} ± ${value.tolerance}` : String(value.value); }
  return '';
}
