import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { internshipContexts, internshipsOverview, internshipStates } from '@/lib/internships/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('plc.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/stages';
const api = '/api/v1/stg/';

export default async function StagesAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await internshipsOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('plc.title')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('plc.title')}</span>}</nav>;
  if (!data) {
    const scopes = await internshipContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('plc.title')}</h1><p>{t('thes.pick_scope')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const statistics = data.statistics as { region: string | null; state: string; total: number }[];
  const regions = [...new Set(statistics.map(row => row.region ?? t('plc.no_territory')))];
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('plc.title')}</p><h1>Stages — {data.scope.label}</h1>
        <p>{t('plc.lead')}</p></section>
      {notice}
      <Panel title={t('plc.requests')} id="stages">
        {data.internships.length === 0 ? <p>{t('empty.no_internship')}</p> : (
          <Table label={t('plc.title')} head={[t('common.internship'), t('role.intern'), t('common.company'), t('common.period'), t('common.state')]}>
            {data.internships.map(item => <tr key={item.id}><td><a href={'/stages?id=' + item.id}>{item.title}</a></td><td>{item.student}</td><td>{item.company}</td>
              <td>{item.starts_on} → {item.ends_on}</td><td><Badge tone={item.state === 'requested' ? 'info' : item.state === 'validated' ? 'ok' : 'muted'}>{internshipStates[item.state]}</Badge></td></tr>)}
          </Table>
        )}
      </Panel>
      <Panel title={t('plc.templates')} id="modeles">
        <p className="muted">Un modèle n’est utilisable qu’après approbation par une autre personne que son auteur. Repères disponibles : {'{{etudiant}} {{entreprise}} {{representant}} {{titre}} {{missions}} {{lieu}} {{debut}} {{fin}} {{heures}} {{maitre_de_stage}} {{encadreur}} {{etablissement}} {{formation}}'}.</p>
        {data.templates.length === 0 ? <p>{t('empty.no_template')}</p> : (
          <ul>{data.templates.map(row => <li key={row.id}>{row.title} — {row.legal_reference} <span className="muted">({row.author})</span>{' '}
            {row.retired_at ? <Badge tone="muted">{t('state.withdrawn_m')}</Badge> : row.approved_at ? <Badge tone="ok">{t('state.approved_m')}</Badge> : <Badge tone="warn">{t('state.to_approve')}</Badge>}
            {can.sign && !row.own && !row.approved_at && !row.retired_at && <ActionForm inline action={api + 'approve-template'} back={back} hidden={{ templateId: row.id }} submit={t('act.approve')} />}
            {can.manage && !row.retired_at && <ActionForm inline action={api + 'retire-template'} back={back} hidden={{ templateId: row.id }} submit={t('common.remove')} confirm={t('plc.template_withdrawn')} />}</li>)}</ul>
        )}
        {can.manage && (
          <Editor summary={t('plc.new_template')}>
            <ActionForm action={api + 'templates'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('plc.save_template')}>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">{t('plc.legal_reference')}<input name="legalReference" required maxLength={1000} /></label>
              <label className="studio-wide">{t('plc.agreement_text')}<textarea name="body" required rows={10} maxLength={40000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('plc.grids')} id="grilles">
        {data.grids.length === 0 ? <p>{t('plc.no_grid')}</p> : <ul>{data.grids.map(row => <li key={row.id}>{row.title} (sur {row.scale}) — {row.criteria.map(item => `${item.label} ×${item.weight}`).join(', ')}</li>)}</ul>}
        {can.manage && (
          <Editor summary={t('plc.new_grid')}>
            <ActionForm action={api + 'grids'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('plc.save_grid')}>
              <label>{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label>{t('plc.scale')}<input name="scale" required inputMode="decimal" defaultValue="20" /></label>
              <label className="studio-wide">{t('plc.criteria')}<textarea name="criteria" required rows={5} placeholder={t('plc.criteria_hint')} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('plc.stats_by_territory')} id="statistiques">
        {statistics.length === 0 ? <p>{t('empty.no_data')}</p> : (
          <Table label={t('plc.stats')} head={[t('plc.territory'), ...Object.values(internshipStates)]}>
            {regions.map(region => <tr key={region}><td>{region}</td>{Object.keys(internshipStates).map(state => <td key={state}>{statistics.find(row => (row.region ?? t('plc.no_territory')) === region && row.state === state)?.total ?? 0}</td>)}</tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}
