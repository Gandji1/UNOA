import type { Metadata } from 'next';
import { enrollmentStates, modalityLabels, mySpace, publicCatalogue, rplStates } from '@/lib/short/store';
import { ActionForm, Badge, Panel, Table } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('mcpd.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/short/';
const back = '/formations-courtes/mes';

export default async function Mes({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const [data, catalogue] = await Promise.all([mySpace(settings, actor), publicCatalogue(settings, null)]);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('mcpd.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('cpd.eyebrow')}</p><h1>{t('mcpd.title')}</h1>
        <p>{t('mcpd.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {data.enrollments.length === 0 ? <Panel title={t('mcpd.enrolments')} id="inscriptions"><p>{t('mcpd.no_enrolment')} <a href="/formations-courtes">{t('mcpd.see_catalogue')}</a></p></Panel> : data.enrollments.map(item => (
        <Panel key={item.id} title={item.title} id={'e' + item.id.slice(0, 8)}>
          <p>{t('mcpd.session_line', { session: item.session, modality: t(modalityLabels[item.modality]), from: item.starts_on, to: item.ends_on })} <Badge tone={item.state === 'completed' ? 'ok' : item.state === 'enrolled' ? 'info' : 'muted'}>{t(enrollmentStates[item.state])}</Badge></p>
          <Table label={t('mcpd.progress_label', { title: item.title })} head={[t('cpd.module'), t('common.outcome')]}>
            {item.progress.modules.map(module => <tr key={module.id}><td>{module.title}</td><td>{module.score === null ? t('mcpd.to_come') : `${module.score} / 100`}</td></tr>)}
          </Table>
          <p className="muted">{t('mcpd.pass_rule', { threshold: item.pass_threshold })}</p>
          {item.certificate && <p><a className="action" href={`/documents/voir?id=${item.certificate}`}>{t('mcpd.see_certificate')}</a></p>}
          {item.state === 'enrolled' && <ActionForm inline action={api + 'withdraw'} back={back} hidden={{ enrollmentId: item.id }} submit={t('mcpd.withdraw')} />}
          {['completed', 'not_passed'].includes(item.state) && !item.rated && (
            <ActionForm action={api + 'feedback'} back={back} hidden={{ enrollmentId: item.id }} submit={t('mcpd.give_view')}>
              <label>{t('mcpd.satisfaction')}<select name="rating"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select></label>
              <label className="studio-wide">{t('common.comment')}<textarea name="comment" maxLength={2000} /></label>
            </ActionForm>
          )}
        </Panel>
      ))}
      <Panel title={t('cpd.recognition')} id="acquis">
        <p className="studio-help">{t('mcpd.recognition_help')}</p>
        {data.rpl.length > 0 && <ul>{data.rpl.map(item => <li key={item.id}>{item.target} — {t(rplStates[item.state])}{item.decision ? ` : ${item.decision}` : ''}</li>)}</ul>}
        {catalogue.length > 0 && (
          <ActionForm action={api + 'rpl'} back={back} submit={t('mcpd.file_request')}>
            <label>{t('mcpd.course')}<select name="courseId">{catalogue.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
            <label>{t('mcpd.target')}<input name="target" required maxLength={200} /></label>
            <label className="studio-wide">{t('mcpd.experience')}<textarea name="experience" required rows={4} maxLength={6000} /></label>
          </ActionForm>
        )}
      </Panel>
    </main>
  );
}
