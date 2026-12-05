import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { grdContexts, grdOverview, invariants, roundingLabels, sessionLabels } from '@/lib/grades/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('marks.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/notes';
const api = '/api/v1/grd/';
const policyStates: Record<string, [Key, 'ok' | 'warn' | 'muted']> = { draft: ['state.draft', 'warn'], published: ['state.in_force', 'ok'], retired: ['state.withdrawn_f', 'muted'] };
const juryStates: Record<string, [Key, 'ok' | 'warn' | 'info']> = { constituted: ['state.constituted_m', 'warn'], deliberated: ['jury.deliberated', 'info'], published: ['state.published_m', 'ok'] };

export default async function Notes({ searchParams }: { searchParams: Promise<Search> }) {
  const { format, moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const crumbs = (label?: string) => <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {label ? <><a href={path}>{t('marks.title')}</a> › <span aria-current="page">{label}</span></> : <span aria-current="page">{t('marks.title')}</span>}</nav>;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await grdOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  if (!data) {
    const scopes = await grdContexts(settings, actor);
    return (
      <main id="contenu" className="studio">
        {crumbs()}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('marks.title')}</h1><p>{t('staff.pick_scope')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : (
          <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>
        )}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const anomalies = field(search.controle) ? await invariants(settings, actor, data.scope.id) : null;
  return (
    <main id="contenu" className="studio">
      {crumbs(data.scope.label)}
      <section className="studio-heading"><p className="eyebrow">{t('marks.title')}</p><h1>{data.scope.label}</h1>
        <p>{t('marks.lead')}</p></section>
      {notice}

      <Panel title={t('marks.policies')} id="regles">
        <p className="studio-help">{t('marks.policy_help')}</p>
        {data.policies.length === 0 ? <p>{t('marks.no_policy')}</p> : (
          <Table label={t('marks.policies')} head={[t('marks.policy'), t('common.reach'), t('marks.scale'), t('marks.compensation'), t('marks.session_two'), t('thes.jury'), t('fin.effect'), t('common.state'), '']}>
            {data.policies.map(item => <tr key={item.id}><td>{item.label}</td><td>{item.scope_label}{item.version_title ? ' · ' + item.version_title : ''}</td>
              <td>{t('marks.scale_line', { scale: format.number(Number(item.scale_max)), average: format.number(Number(item.pass_mark)), unit: format.number(Number(item.unit_pass_mark)) })}<br /><span className="muted">{t('marks.rounding_line', { rounding: t(roundingLabels[item.rounding]), decimals: item.decimals })}</span></td>
              <td>{item.compensation ? t('marks.compensation_yes', { floor: format.number(Number(item.compensation_floor)) }) : t('common.no_lc')}</td><td>{item.resit ? (item.resit_rule === 'best' ? t('marks.resit_best') : t('marks.resit_replace')) : t('common.no_lc')}</td>
              <td>{t('marks.jury_line', { quorum: item.jury_quorum, days: item.appeal_days })}</td><td>{item.effective_from}</td><td><Badge tone={policyStates[item.state][1]}>{t(policyStates[item.state][0])}</Badge></td>
              <td>{data.rights.policy && item.state === 'draft' && <ActionForm inline action={api + 'publish-policy'} back={back} hidden={{ policyId: item.id }} submit={t('common.publish')} />}
                {data.rights.policy && item.state === 'published' && <ActionForm inline action={api + 'retire-policy'} back={back} hidden={{ policyId: item.id }} submit={t('common.remove')} />}</td></tr>)}
          </Table>
        )}
        {data.rights.policy && (
          <Editor summary={t('marks.new_policy')}>
            <ActionForm action={api + 'policy'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('act.save_draft')}>
              <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
              <label>{t('marks.program_optional')}<select name="programVersionId"><option value="">{t('marks.all_programs')}</option>
                {data.versions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
              <label>{t('marks.max_mark')}<input name="scaleMax" required inputMode="decimal" /></label>
              <label>{t('marks.pass_average')}<input name="passMark" required inputMode="decimal" /></label>
              <label>{t('marks.unit_threshold')}<input name="unitPassMark" required inputMode="decimal" /></label>
              <label>{t('marks.rounding')}<select name="rounding">{Object.entries(roundingLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('marks.decimals')}<input name="decimals" inputMode="numeric" defaultValue="2" /></label>
              <label className="studio-check"><input type="checkbox" name="compensation" /> {t('marks.compensation_allowed')}</label>
              <label>{t('marks.compensation_floor')}<input name="compensationFloor" inputMode="decimal" /></label>
              <label className="studio-check"><input type="checkbox" name="resit" /> {t('marks.second_session')}</label>
              <label>{t('marks.second_session_rule')}<select name="resitRule"><option value="best">{t('marks.best_of_two')}</option><option value="replace">{t('marks.second_replaces')}</option></select></label>
              <label>{t('marks.jury_quorum')}<input name="juryQuorum" required inputMode="numeric" /></label>
              <label>{t('marks.appeal_days')}<input name="appealDays" inputMode="numeric" defaultValue="15" /></label>
              <label>{t('common.effective_from')}<input type="date" name="effectiveFrom" required /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('marks.cohorts')} id="cohortes">
        {data.cohorts.length === 0 ? <p>{t('marks.no_cohort')}</p> : (
          <Table label={t('scol.cohorts')} head={[t('scol.cohort'), t('scol.program'), t('marks.policy_in_force'), t('common.periods')]}>
            {data.cohorts.map(item => <tr key={item.id}><td>{item.label}<br /><span className="muted">{item.code} · {item.academic_year}</span></td><td>{item.version_title}</td>
              <td>{item.policy_id ? data.policies.find(policy => policy.id === item.policy_id)?.label ?? t('marks.policy_inherited') : <Badge tone="warn">{t('marks.no_policy_badge')}</Badge>}</td>
              <td><ul>{item.periods.map(period => <li key={period.id}><a href={`${path}/saisie?cohorte=${item.id}&periode=${period.id}`}>{t('marks.period_marks', { label: period.label })}</a></li>)}</ul>
                {data.rights.jury && item.policy_id && item.periods.length > 0 && (
                  <Editor summary={t('marks.form_jury')}>
                    <ActionForm action={api + 'juries'} back={back} hidden={{ cohortId: item.id }} submit={t('marks.form_jury_submit')}>
                      <label>{t('common.period')}<select name="periodId">{item.periods.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label>
                      <label>{t('common.session')}<select name="session"><option value="first">{t('marks.first_session')}</option><option value="resit">{t('marks.second_session')}</option></select></label>
                      <label>{t('marks.results_publication')}<input type="datetime-local" name="publishAt" required /></label>
                      <label>{t('marks.label_optional')}<input name="label" maxLength={200} /></label>
                    </ActionForm>
                  </Editor>
                )}</td></tr>)}
          </Table>
        )}
      </Panel>

      <Panel title={t('marks.juries')} id="jurys">
        {data.juries.length === 0 ? <p>{t('marks.no_jury')}</p> : (
          <Table label={t('marks.juries')} head={[t('thes.jury'), t('scol.cohort'), t('common.session'), t('common.publication'), t('marks.decisions'), t('common.state')]}>
            {data.juries.map(item => <tr key={item.id}><td><a href={`${path}/jury?id=${item.id}`}>{item.label}</a></td><td>{item.cohort}</td><td>{t(sessionLabels[item.session])}</td>
              <td>{moment(item.publish_at)}</td><td>{item.decisions}</td><td><Badge tone={juryStates[item.state][1]}>{t(juryStates[item.state][0])}</Badge></td></tr>)}
          </Table>
        )}
      </Panel>

      <Panel title={t('marks.appeals')} id="contestations">
        {data.appeals.length === 0 ? <p>{t('marks.no_appeal')}</p> : data.appeals.map(item => (
          <section key={item.id} className="studio-panel">
            <p><strong>{item.name}</strong>{t('marks.appeal_line', { jury: item.jury_label, at: moment(item.filed_at) })} <Badge tone={item.state === 'filed' ? 'warn' : item.state === 'upheld' ? 'ok' : 'muted'}>
              {item.state === 'filed' ? t('marks.to_examine') : item.state === 'upheld' ? t('marks.upheld') : t('state.rejected_f')}</Badge></p>
            <p>{item.reason}</p>{item.response && <p className="muted">{t('marks.answer', { response: item.response })}</p>}
            {item.state === 'upheld' && <p><a href={`${path}/jury?id=${item.jury_id}#rectifier`}>{t('marks.correct_by_amendment')}</a></p>}
            {data.rights.appeal && item.state === 'filed' && (
              <ActionForm action={api + 'decide-appeal'} back={back} hidden={{ appealId: item.id }} submit={t('act.decide')}>
                <label>{t('marks.outcome')}<select name="outcome"><option value="rejected">{t('marks.dismiss')}</option><option value="upheld">{t('marks.upheld_correction')}</option></select></label>
                <label className="studio-wide">{t('marks.reasoned_answer')}<textarea name="response" required maxLength={4000} /></label>
              </ActionForm>
            )}
          </section>
        ))}
      </Panel>

      <Panel title={t('marks.checks')} id="controles" actions={<a className="secondary" href={`${back}&controle=1#controles`}>{t('marks.run_checks')}</a>}>
        {anomalies === null ? <p>{t('marks.checks_help')}</p>
          : anomalies.length === 0 ? <p className="studio-notice success" role="status">{t('marks.no_anomaly')}</p>
          : <ul>{anomalies.map((item, index) => <li key={index}><Badge tone="danger">{item.kind}</Badge> {item.detail}</li>)}</ul>}
      </Panel>
    </main>
  );
}
