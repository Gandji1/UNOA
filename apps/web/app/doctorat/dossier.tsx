import { ethicsLabels, reviewLabels } from '@/lib/doctorate/store';
import { ActionForm, Badge, Editor, Table } from '../administration/forms';
import { speak } from '@/lib/i18n/locale';

type Dossier = Awaited<ReturnType<typeof import('@/lib/doctorate/store').doctoralSpace>>['theses'][number];

// A doctoral file, shown to the doctoral candidate, the director, the committee and the school.
export async function DoctoralFile({ item, back, actor, manage, authorize, ethics }: { item: Dossier; back: string; actor: string; manage?: boolean; authorize?: boolean; ethics?: boolean }) {
  const { moment, t } = await speak();
  const api = '/api/v1/phd/';
  const hidden = { projectId: item.project.id };
  const own = item.project.author_id === actor;
  const committee = item.committee.some(member => member.account_id === actor);
  const pending = item.reviews.find(review => !review.decision);
  return (
    <section className="studio-panel">
      <h3><a href={`/memoires/projet?id=${item.project.id}`}>{item.project.title}</a> {item.active ? <Badge tone="ok">inscrit {item.active.academic_year}</Badge> : <Badge tone="danger">{t('pfile.enrolment_lapsed')}</Badge>}
        {item.authorization && <> <Badge tone="ok">{t('pfile.defence_allowed')}</Badge></>}</h3>
      <p className="muted">{t('pfile.since_line', { school: item.school, lab: item.lab, from: item.meta.started_on })}</p>
      <Table label={t('pfile.defence_conditions')} head={[t('common.condition'), t('common.state')]}>
        {item.conditions.map(condition => <tr key={condition.label}><td>{t(condition.label, condition.values)}</td><td>{condition.met ? <Badge tone="ok">{t('pfile.condition_met')}</Badge> : <Badge tone="warn">{t('pfile.to_fill')}</Badge>}</td></tr>)}
      </Table>
      <p>{t('pfile.enrollments_prefix')} {item.enrollments.map(row => t('pfile.enrollment_line', { year: row.academic_year, until: row.valid_until })).join(', ')}</p>
      <p>{t('pfile.committee_prefix')} {item.committee.map(member => member.name).join(', ') || t('thes.to_appoint')}</p>
      <ul>{item.reviews.map(review => <li key={review.academic_year}>{review.academic_year} — {review.decision ? t('pfile.review_line', { decision: t(reviewLabels[review.decision]), opinion: review.opinion ?? '' }) : t('pfile.report_waiting')}</li>)}</ul>
      <p>{t('pfile.trainings_prefix')} {item.trainings.map(training => t('pfile.training_line', { title: training.title, hours: training.hours, state: training.validated_at ? t('pfile.validated_suffix') : t('pfile.to_validate_suffix') })).join(' ; ') || t('pfile.none_f')}</p>
      <p>{t('pfile.publications_prefix')} {item.publications.map(publication => t('pfile.publication_line', { title: publication.title, venue: publication.venue, year: publication.year, status: publication.status })).join(' ; ') || t('pfile.none_f')}</p>
      <p>{t('pfile.ethics_prefix')} {item.ethics.map(review => t('pfile.ethics_line', { decision: t(ethicsLabels[review.decision]), committee: review.committee, reference: review.reference ?? '', at: moment(review.recorded_at) })).join(' ; ') || t('pfile.no_opinion')}</p>
      {own && <div className="studio-actions">
        <Editor summary={t('pfile.file_yearly_report')}>
          <ActionForm action={api + 'annual-report'} back={back} hidden={hidden} submit={t('act.deposit')}>
            <label>{t('pfile.academic_year')}<input name="academicYear" required defaultValue={item.active?.academic_year ?? ''} /></label>
            <label className="studio-wide">{t('common.report')}<textarea name="report" required rows={5} maxLength={20000} /></label>
          </ActionForm>
        </Editor>
        <Editor summary={t('pfile.declare_training')}>
          <ActionForm action={api + 'trainings'} back={back} hidden={hidden} submit={t('act.declare')}>
            <label>{t('common.nature')}<select name="kind"><option value="course">{t('pfile.course')}</option><option value="seminar">{t('pfile.seminar')}</option><option value="school">{t('pfile.summer_school')}</option><option value="other">{t('common.other')}</option></select></label>
            <label>{t('common.name_of')}<input name="title" required maxLength={300} /></label><label>{t('staff.hours')}<input name="hours" required inputMode="numeric" /></label>
            <label className="studio-wide">{t('pfile.proof')}<input name="evidence" required maxLength={1000} /></label>
          </ActionForm>
        </Editor>
        <Editor summary={t('pfile.declare_publication')}>
          <ActionForm action={api + 'publications'} back={back} hidden={hidden} submit={t('act.declare')}>
            <label>{t('common.nature')}<select name="kind"><option value="article">{t('pfile.article')}</option><option value="conference">{t('pfile.conference_paper')}</option><option value="poster">{t('pfile.poster')}</option><option value="book">{t('pfile.book')}</option><option value="other">{t('common.other')}</option></select></label>
            <label>{t('common.title')}<input name="title" required maxLength={400} /></label><label>{t('pfile.journal_or_event')}<input name="venue" required maxLength={300} /></label>
            <label>{t('pfile.year')}<input name="year" required inputMode="numeric" /></label>
            <label>{t('common.status')}<select name="status"><option value="submitted">{t('pfile.submitted_f')}</option><option value="accepted">{t('pfile.accepted_f')}</option><option value="published">{t('state.published_f')}</option></select></label>
            <label>{t('pfile.doi')}<input name="doi" maxLength={200} /></label>
          </ActionForm>
        </Editor>
      </div>}
      {committee && pending && (
        <ActionForm action={api + 'review'} back={back} hidden={{ ...hidden, academicYear: pending.academic_year }} submit={t('pfile.committee_opinion')}>
          <p className="studio-wide">{pending.report}</p>
          <label>{t('pfile.decision')}<select name="decision">{Object.entries(reviewLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label className="studio-wide">{t('pfile.reasoned_opinion')}<textarea name="opinion" required maxLength={8000} /></label>
        </ActionForm>
      )}
      {manage && <div className="studio-actions">
        {item.trainings.filter(training => !training.validated_at).map(training => <ActionForm key={training.id} inline action={api + 'validate-training'} back={back} hidden={{ ...hidden, trainingId: training.id }} submit={`Valider « ${training.title} »`} />)}
        <Editor summary={t('pfile.re_enrol')}>
          <ActionForm action={api + 'reenrol'} back={back} hidden={hidden} submit={t('pfile.re_enrol')}>
            <label>{t('pfile.year')}<input name="academicYear" required /></label><label>{t('common.start')}<input type="date" name="validFrom" required /></label><label>{t('common.end')}<input type="date" name="validUntil" required /></label>
          </ActionForm>
        </Editor>
      </div>}
      {ethics && (
        <Editor summary={t('pfile.record_ethics')}>
          <ActionForm action={api + 'ethics'} back={back} hidden={hidden} submit={t('common.save')}>
            <label>{t('pfile.committee')}<input name="committee" required maxLength={200} /></label><label>{t('common.reference')}<input name="reference" required maxLength={120} /></label>
            <label>{t('pfile.opinion')}<select name="decision">{Object.entries(ethicsLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
            <label className="studio-wide">{t('pfile.observations')}<textarea name="note" required maxLength={4000} /></label>
          </ActionForm>
        </Editor>
      )}
      {authorize && !item.authorization && !own && <ActionForm inline action={api + 'authorize'} back={back} hidden={hidden} submit={t('pfile.allow_defence')} />}
    </section>
  );
}
