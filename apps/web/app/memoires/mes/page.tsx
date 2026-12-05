import type { Metadata } from 'next';
import { levelLabels, mySpace, projectStates } from '@/lib/theses/store';
import { ActionForm, Badge, Panel, Table } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('mwork.title') };
}
export const dynamic = 'force-dynamic';

const relations: Record<string, Key> = { author: 'common.author', supervisor: 'role.supervisor', jury: 'role.jury_member' };

export default async function Mes({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await mySpace(settings, actor);
  const back = '/memoires/mes';
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('thes.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('common.research')}</p><h1>{t('mwork.title')}</h1>
        <p>{t('mwork.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title={t('mwork.my_works')} id="travaux">
        {data.projects.length === 0 ? <p>{t('mwork.none')}</p> : (
          <Table label={t('mwork.works')} head={[t('common.title'), t('common.level'), t('mwork.my_role'), t('common.state')]}>
            {data.projects.map(item => <tr key={item.id + item.relation}><td><a href={`/memoires/projet?id=${item.id}`}>{item.title}</a></td><td>{t(levelLabels[item.level])}</td>
              <td>{t(relations[item.relation])}</td><td><Badge tone={item.state === 'archived' ? 'ok' : item.state === 'rejected' ? 'danger' : 'info'}>{t(projectStates[item.state])}</Badge></td></tr>)}
          </Table>
        )}
      </Panel>
      <Panel title={t('mwork.start')} id="demarrer">
        <ActionForm action="/api/v1/thesis/projects" back={back} submit={t('mwork.create')}>
          <label>{t('mwork.proposed_topic')}<select name="topicId"><option value="">{t('mwork.own_topic')}</option>{data.topics.map(topic => <option key={topic.id} value={topic.id}>{topic.title} — {t(levelLabels[topic.level])} ({topic.scope})</option>)}</select></label>
          <label>{t('mwork.enrolment')}<select name="registrationId"><option value="">—</option>{data.registrations.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label>{t('mwork.unit')}<select name="unitId"><option value="">—</option>{data.registrations.flatMap(item => item.units).map(unit => <option key={unit.id} value={unit.id}>{unit.title}</option>)}</select></label>
          <label>{t('mwork.institution_if_own')}<select name="scopeId"><option value="">—</option>{[...new Map(data.registrations.map(item => [item.scope_id, item.label] as const)).entries()].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>{t('mwork.level_if_own')}<select name="level">{Object.entries(levelLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={300} /></label>
          <label className="studio-wide">{t('common.summary')}<textarea name="abstract" maxLength={6000} /></label>
          <label className="studio-check"><input type="checkbox" name="confidential" /> {t('mwork.confidential')}</label>
        </ActionForm>
      </Panel>
    </main>
  );
}
