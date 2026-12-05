import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { levelLabels, projectStates, thesisContexts, thesisOverview } from '@/lib/theses/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('thes.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/memoires';
const api = '/api/v1/thesis/';
const topicStates: Record<string, Key> = { proposed: 'state.to_validate', open: 'state.open_m', taken: 'state.assigned', closed: 'state.shut' };

export default async function MemoiresAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await thesisOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('thes.title')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('thes.title')}</span>}</nav>;
  if (!data) {
    const scopes = await thesisContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('thes.title')}</h1><p>{t('thes.pick_scope')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('common.research')}</p><h1>{t('thes.heading_of', { scope: data.scope.label })}</h1>
        <p>{t('thes.lead')}</p></section>
      {notice}
      <Panel title={t('thes.rules')} id="reglement">
        {data.rules.length === 0 ? <p>{t('thes.no_rules')}</p> : (
          <Table label={t('thes.rules_short')} head={[t('common.level'), t('common.reach'), t('thes.jury'), t('thes.reviewers'), t('thes.external'), t('thes.similarity'), t('thes.embargo'), t('thes.notice'), t('thes.doctorate'), t('thes.effect')]}>
            {data.rules.map(rule => <tr key={rule.id}><td>{t(levelLabels[rule.level])}</td><td>{rule.scope}</td><td>{rule.min_jury}</td><td>{rule.rapporteurs}</td><td>{rule.external_member ? t('thes.required_m') : t('common.no_lc')}</td>
              <td>≥ {rule.similarity_threshold} %</td><td>{t('thes.years_count', { count: rule.max_embargo_years })}</td><td>{rule.notice_days} j</td>
              <td>{rule.level === 'doctorat' ? t('thes.doctorate_rule', { years: rule.max_years ?? '—', hours: rule.training_hours ?? 0, ethics: rule.ethics_required ? t('thes.ethics_required_f') : t('thes.ethics_per_project') }) : '—'}</td><td>{rule.effective_from}</td></tr>)}
          </Table>
        )}
        {can.manage && (
          <Editor summary={t('thes.new_rules')}>
            <ActionForm action={api + 'rules'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('common.save')}>
              <label>{t('common.level')}<select name="level">{Object.entries(levelLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('thes.jury_min')}<input name="minJury" required inputMode="numeric" /></label>
              <label>{t('thes.reviewers')}<input name="rapporteurs" inputMode="numeric" defaultValue="0" /></label>
              <label className="studio-check"><input type="checkbox" name="externalMember" /> {t('thes.external_required')}</label>
              <label>{t('thes.similarity_threshold')}<input name="similarityThreshold" required inputMode="numeric" /></label>
              <label>{t('thes.embargo_max')}<input name="maxEmbargoYears" inputMode="numeric" defaultValue="0" /></label>
              <label>{t('thes.notice_days')}<input name="noticeDays" inputMode="numeric" defaultValue="0" /></label>
              <label>{t('thes.doctorate_max_years')}<input name="maxYears" inputMode="numeric" /></label>
              <label>{t('thes.doctorate_hours')}<input name="trainingHours" inputMode="numeric" /></label>
              <label className="studio-check"><input type="checkbox" name="ethicsRequired" /> {t('thes.ethics_always')}</label>
              <label>{t('common.effective_from')}<input type="date" name="effectiveFrom" required /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('thes.topics')} id="sujets">
        {data.topics.length === 0 ? <p>{t('thes.no_topic')}</p> : (
          <Table label={t('thes.topics')} head={[t('thes.topic'), t('common.level'), t('thes.proposed_by'), t('common.state'), '']}>
            {data.topics.map(topic => <tr key={topic.id}><td>{topic.title}</td><td>{t(levelLabels[topic.level])}</td><td>{topic.name}</td><td>{t(topicStates[topic.state])}</td>
              <td>{can.validate && topic.state === 'proposed' && topic.proposed_by !== actor && <div className="studio-actions">
                <ActionForm inline action={api + 'validate-topic'} back={back} hidden={{ topicId: topic.id, decision: 'open' }} submit={t('common.open')} />
                <ActionForm inline action={api + 'validate-topic'} back={back} hidden={{ topicId: topic.id, decision: 'closed' }} submit={t('act.refuse')} /></div>}</td></tr>)}
          </Table>
        )}
        <Editor summary={t('thes.propose_topic')}>
          <ActionForm action={api + 'topics'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('act.propose')}>
            <label>{t('common.level')}<select name="level">{Object.entries(levelLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
            <label className="studio-wide">{t('thes.topic')}<input name="title" required maxLength={300} /></label>
            <label className="studio-wide">{t('thes.presentation')}<textarea name="summary" required maxLength={6000} /></label>
          </ActionForm>
        </Editor>
      </Panel>
      <Panel title={t('common.projects')} id="projets">
        {data.projects.length === 0 ? <p>{t('empty.no_project')}</p> : (
          <Table label={t('common.projects')} head={[t('common.title'), t('common.author'), t('common.level'), t('role.director'), t('common.state')]}>
            {data.projects.map(item => <tr key={item.id}><td><a href={`/memoires/projet?id=${item.id}`}>{item.title}</a>{item.confidential && <> <Badge tone="muted">confidentiel</Badge></>}</td>
              <td>{item.author}</td><td>{t(levelLabels[item.level])}</td><td>{item.director ?? <Badge tone="warn">{t('thes.to_appoint')}</Badge>}</td><td>{t(projectStates[item.state])}</td></tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}
