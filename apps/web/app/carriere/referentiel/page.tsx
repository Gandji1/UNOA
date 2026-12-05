import type { Metadata } from 'next';
import { referential } from '@/lib/careers/store';
import { ActionForm, Panel } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('skf.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/car/';
const back = '/carriere/referentiel';

export default async function Referentiel({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await referential(settings, actor);
  const label = (id: string) => data.competencies.find(item => item.id === id)?.label ?? id;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <span aria-current="page">{t('skf.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('skf.eyebrow')}</p><h1>{t('skf.title')}</h1>
        <p>{t('skf.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title={t('skf.competences_translations')} id="competences">
        {data.competencies.length === 0 ? <p>{t('skf.none')}</p> : <ul>{data.competencies.map(item => <li key={item.id}><strong>{item.code}</strong> — {item.label} <span className="muted">({item.scope}{item.labels.length ? ' · ' + item.labels.map(row => `${row.language} : ${row.label}`).join(' · ') : ''})</span>
          {item.editable && <ActionForm inline action={api + 'competency-label'} back={back} hidden={{ competencyId: item.id }} submit={t('skf.translate')}><input name="language" required maxLength={6} placeholder="en" aria-label={t('common.language')} /><input name="label" required maxLength={200} placeholder={t('common.label')} aria-label={t('skf.translated_label')} /></ActionForm>}</li>)}</ul>}
      </Panel>
      {data.courses.length > 0 && data.competencies.length > 0 && (
        <Panel title={t('skf.courses')} id="cours">
          {data.courses.map(course => <div key={course.id}><p><strong>{course.code}</strong> — {course.title} : {course.linked.length ? course.linked.map(label).join(', ') : t('skf.no_competence_lc')}</p>
            <ActionForm inline action={api + 'link-course'} back={back} hidden={{ courseId: course.id }} submit={t('skf.link')}><select name="competencyId" aria-label={t('skf.competence')}>{data.competencies.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></ActionForm></div>)}
        </Panel>
      )}
      {data.assessments.length > 0 && data.competencies.length > 0 && (
        <Panel title={t('skf.my_assessments')} id="evaluations">
          {data.assessments.map(item => <div key={item.id}><p><strong>{item.title}</strong> ({item.offering}) : {item.linked.length ? item.linked.map(label).join(', ') : t('skf.no_competence_lc')}</p>
            <ActionForm inline action={api + 'link-assessment'} back={back} hidden={{ assessmentId: item.id }} submit={t('skf.link')}><select name="competencyId" aria-label={t('skf.competence')}>{data.competencies.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}</select></ActionForm></div>)}
        </Panel>
      )}
    </main>
  );
}
