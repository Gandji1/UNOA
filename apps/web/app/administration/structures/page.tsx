import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { orgContexts, orgDetails } from '@/lib/org/store';
import { ActionForm, Badge, Editor, Panel, shortId, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { format, t } = await speak();
  return { title: t('struct.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/structures';
const api = '/api/v1/org/';

const statusLabels: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'danger']> = {
  proposed: ['state.proposed_f', 'warn'], active: ['state.active_f', 'ok'], rejected: ['state.refused_f', 'danger'], closed: ['state.closed_f', 'muted'],
};
const capacityLabels: Record<string, Key> = { titular: 'office.titular', deputy: 'office.deputy', interim: 'office.interim' };
const changeLabels: Record<string, Key> = { closure: 'structure.closure', merger: 'structure.merger', transfer: 'structure.transfer' };
const stateLabels: Record<string, Key> = { requested: 'common.pending', approved: 'state.approved_f', rejected: 'state.refused_f' };

async function Status({ status }: { status: string | null }) {
  const { format, t } = await speak();
  if (!status) return <Badge tone="info">{t('scope.level.institution')}</Badge>;
  const [label, tone] = statusLabels[status];
  return <Badge tone={tone}>{t(label)}</Badge>;
}

export default async function Structures({ searchParams }: { searchParams: Promise<Search> }) {
  const { format, moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const token = (await cookies()).get(cookieName(settings, 'session'))?.value;
  const actor = await sessionAccount(settings, token).catch(() => null);
  if (!actor) redirect('/connexion');

  const search = await searchParams;
  const contexts = await orgContexts(settings, actor);
  const requested = field(search.scope);
  const selected = scopeIdFormat.test(requested) ? requested : contexts[0]?.id;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  if (!selected) {
    return (
      <main id="contenu" className="studio">
        <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › Structures</nav>
        <section className="studio-heading"><h1>{t('struct.title')}</h1>
          <p>{t('struct.none_granted')}</p></section>
      </main>
    );
  }
  const data = await orgDetails(settings, actor, selected).catch(error => {
    if (error instanceof Problem) return null;
    throw error;
  });
  if (!data) {
    return (
      <main id="contenu" className="studio">
        <section className="studio-panel"><h1>{t('struct.title')}</h1>{notice}
          <p>{t('struct.unreachable')}</p><p><a href={path}>{t('struct.pick_allowed')}</a></p></section>
      </main>
    );
  }
  const { scope, children, unitTypes, positions, capacity, changes, lineage, vacancies } = data;
  const back = `${path}?scope=${scope.id}`;
  const unit = scope.nature === 'academic_unit';
  const living = !unit || scope.status === 'active';
  const others = contexts.filter(item => item.id !== scope.id);

  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs">
        <a href="/espace">{t('nav.my_space')}</a> › <a href={path}>{t('common.structures')}</a>
        {scope.parent_label && <> › {scope.parent_label}</>} › <span aria-current="page">{scope.label}</span>
      </nav>
      <section className="studio-heading">
        <p className="eyebrow">{t('struct.eyebrow')}</p>
        <h1>{scope.label}</h1>
        <p>{t('struct.lead')}</p>
      </section>
      {notice}

      <section className="studio-panel" aria-label={t('struct.pick')}>
        <form method="get" className="studio-form studio-filters">
          <label>{t('common.structure')}<select name="scope" defaultValue={scope.id}>
            {(contexts.some(item => item.id === scope.id) ? contexts : [scope, ...contexts]).map(item => (
              <option key={item.id} value={item.id}>{item.nature === 'institution' ? '◆ ' : ''}{item.label}</option>
            ))}
          </select></label>
          <button type="submit" className="action">{t('common.view')}</button>
        </form>
      </section>

      <Panel title={t('struct.identity')} id="identite">
        <dl className="studio-resolution">
          <div><dt>{t('common.type')}</dt><dd>{scope.type_label}</dd></div>
          <div><dt>{t('common.status')}</dt><dd><Status status={scope.status} /></dd></div>
          {unit && <div><dt>{t('common.code')}</dt><dd>{scope.code}</dd></div>}
          <div><dt>{t('struct.attachment')}</dt><dd>{scope.parent_label ?? t('struct.root')}</dd></div>
          {unit && <div><dt>{t('scope.level.institution')}</dt><dd>{scope.institution_label}</dd></div>}
          <div><dt>{t('attendance.one')}</dt><dd>{moment(scope.present_from)} → {moment(scope.present_until)}</dd></div>
          {unit && <div><dt>{t('struct.public_chart')}</dt><dd>{scope.public ? t('state.published_m') : t('common.not_published_m')}</dd></div>}
        </dl>
        {scope.mission && <p className="lead">{scope.mission}</p>}
        {unit && scope.status === 'proposed' && scope.approve && scope.proposed_by !== actor && (
          <div className="studio-actions">
            <ActionForm inline action={`${api}units/${scope.id}/decide`} back={back} hidden={{ decision: 'approve' }} submit={t('struct.approve_unit')} />
            <ActionForm inline action={`${api}units/${scope.id}/decide`} back={back} hidden={{ decision: 'reject' }} submit={t('act.refuse')} />
          </div>
        )}
        {unit && scope.status === 'proposed' && scope.proposed_by === actor &&
          <p className="studio-help">{t('struct.your_proposal')}</p>}
      </Panel>

      <Panel title={t('struct.chart')} id="organigramme">
        {children.length === 0 ? <p>{t('struct.no_unit')}</p> : (
          <ul className="org-tree">
            {children.map(child => (
              <li key={child.id}>
                <a href={`${path}?scope=${child.id}`}>{child.label}</a>
                <span className="muted"> · {child.type_label} · {child.code}</span> <Status status={child.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {scope.creates && living && (unitTypes.length === 0 ? (
        <section className="studio-panel"><h2>{t('struct.create_unit')}</h2>
          <p>Aucun type d’unité académique n’est déclaré sous « {scope.type_label} ». Déclarez-le dans
            le studio des territoires avec la nature « Unité académique ».</p></section>
      ) : (
        <Editor summary={t('struct.propose_unit')}>
          <ActionForm action={`${api}units`} back={back} hidden={{ parentId: scope.id }} submit={t('act.propose')}
            confirm={t('struct.proposed_help')}>
            <label>{t('common.type')}<select name="typeCode" required>
              {unitTypes.map(type => <option key={type.code} value={type.code}>{type.label}</option>)}
            </select></label>
            <label>{t('common.code')}<input name="code" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,31}" /></label>
            <label className="studio-wide">{t('common.name_of')}<input name="label" required maxLength={160} /></label>
            <label>{t('common.start_utc')}<input type="datetime-local" name="presentFrom" required /></label>
            <label className="studio-checkbox"><input type="checkbox" name="public" /> {t('struct.publish_in_chart')}</label>
            <label className="studio-wide">{t('struct.mission')}<textarea name="mission" maxLength={2000} /></label>
          </ActionForm>
        </Editor>
      ))}

      {unit && scope.write && (scope.status === 'proposed' || scope.status === 'active') && (
        <Editor summary={t('struct.edit_unit')}>
          <ActionForm action={`${api}units/${scope.id}/update`} back={back} submit={t('common.save')}>
            <label className="studio-wide">{t('common.name_of')}<input name="label" required maxLength={160} defaultValue={scope.label} /></label>
            <label className="studio-wide">{t('struct.mission')}<textarea name="mission" maxLength={2000} defaultValue={scope.mission ?? ''} /></label>
            <label className="studio-checkbox"><input type="checkbox" name="public" defaultChecked={scope.public ?? false} /> {t('common.publish')}</label>
          </ActionForm>
        </Editor>
      )}

      {unit && (
        <Panel title={t('struct.offices')} id="postes">
          {vacancies.length > 0 && <p className="studio-notice" role="status">Poste(s) vacant(s) : {vacancies.join(', ')}.</p>}
          {positions.length === 0 ? <p>{t('struct.no_post')}</p> : positions.map(position => (
            <article key={position.id} className="position">
              <h3>{position.title} {position.is_head && <Badge tone="info">{t('struct.unit_lead')}</Badge>}
                {' '}<span className="muted">{position.seats} siège(s){position.public ? ' · public' : ''}</span></h3>
              {position.appointments.length === 0 ? <p className="muted">{t('struct.no_appointment')}</p> : (
                <Table label={(t('struct.appointments') + ' ') + position.title} head={[t('common.person'), t('struct.capacity'), t('common.period'), t('common.reason'), t('common.action')]}>
                  {position.appointments.map(item => (
                    <tr key={item.id}>
                      <td>{item.public_name ?? (t('acces.account') + ' ') + shortId(item.account_id)}</td>
                      <td>{t(capacityLabels[item.capacity])} {item.current && <Badge tone="ok">en fonction</Badge>}</td>
                      <td>{moment(item.effective_from)} → {moment(item.effective_until)}</td>
                      <td>{item.reason}</td>
                      <td>{scope.write && (item.effective_until === null || new Date(item.effective_until) > new Date()) ? (
                        <ActionForm inline action={`${api}appointments/${item.id}/end`} back={back} submit={t('act.end')}>
                          <label className="sr" htmlFor={'end-' + item.id}>{t('struct.end_date')}</label>
                          <input id={'end-' + item.id} type="datetime-local" name="effectiveUntil" required />
                        </ActionForm>
                      ) : '—'}</td>
                    </tr>
                  ))}
                </Table>
              )}
              {scope.write && scope.status === 'active' && (
                <Editor summary={t('struct.appoint_to_post')}>
                  <ActionForm action={`${api}positions/${position.id}/appointments`} back={back} submit={t('act.appoint')}>
                    <label>{t('struct.account_id')}<input name="accountId" required pattern="[0-9a-fA-F\-]{36}" /></label>
                    <label>{t('struct.capacity')}<select name="capacity">
                      {Object.entries(capacityLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                    </select></label>
                    <label>{t('struct.published_name')}<input name="publicName" maxLength={160} /></label>
                    <label>{t('struct.reason_or_act')}<input name="reason" required maxLength={500} /></label>
                    <label>{t('common.start_utc')}<input type="datetime-local" name="effectiveFrom" required /></label>
                    <label>{t('acces.until')}<input type="datetime-local" name="effectiveUntil" /></label>
                  </ActionForm>
                </Editor>
              )}
            </article>
          ))}
          {scope.write && scope.status === 'active' && (
            <Editor summary={t('struct.create_post')}>
              <ActionForm action={`${api}units/${scope.id}/positions`} back={back} submit={t('struct.create_post_submit')}>
                <label>{t('common.name_of')}<input name="title" required maxLength={160} /></label>
                <label>{t('struct.seats')}<input type="number" name="seats" min={1} max={500} defaultValue={1} /></label>
                <label className="studio-checkbox"><input type="checkbox" name="isHead" /> {t('struct.unit_lead')}</label>
                <label className="studio-checkbox"><input type="checkbox" name="public" /> {t('struct.post_public')}</label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
      )}

      {unit && (
        <Panel title={t('struct.capacities')} id="capacites">
          {capacity.length === 0 ? <p>{t('struct.no_capacity')}</p> : (
            <Table label={t('struct.capacities_in_force')} head={[t('lesson.resource'), t('common.quantity'), t('struct.since'), t('common.reason')]}>
              {capacity.map(item => (
                <tr key={item.resource}>
                  <td>{item.resource}</td><td>{format.number(Number(item.quantity))} {item.measure}</td>
                  <td>{moment(item.effective_from)}</td><td>{item.reason}</td>
                </tr>
              ))}
            </Table>
          )}
          {scope.write && scope.status === 'active' && (
            <Editor summary={t('struct.save_capacity')}>
              <ActionForm action={`${api}units/${scope.id}/capacities`} back={back} submit={t('common.save')}>
                <label>{t('lesson.resource')}<input name="resource" required maxLength={120} /></label>
                <label>{t('common.quantity')}<input type="number" name="quantity" required min={0} step="0.01" /></label>
                <label>{t('struct.unit_of_measure')}<input name="measure" required maxLength={60} /></label>
                <label>{t('struct.from_utc')}<input type="datetime-local" name="effectiveFrom" required /></label>
                <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={500} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
      )}

      {unit && (
        <Panel title={t('struct.reorganisations')} id="reorganisations">
          {lineage.length > 0 && (
            <ul>{lineage.map(item => (
              <li key={item.direction + item.other_id}>
                {item.direction === 'successor' ? (t('struct.taken_over_by') + ' ') : (t('struct.takes_over') + ' ')}
                <a href={`${path}?scope=${item.other_id}`}>{item.other_label}</a> ({t(changeLabels[item.kind])})
              </li>
            ))}</ul>
          )}
          {changes.length === 0 ? <p>{t('struct.no_reorg')}</p> : (
            <Table label={t('struct.reorg_requests')} head={[t('common.nature'), t('struct.target'), t('struct.effect'), t('common.state'), t('common.reason'), t('common.decision')]}>
              {changes.map(change => (
                <tr key={change.id}>
                  <td>{t(changeLabels[change.kind])}</td><td>{change.target_label ?? '—'}</td>
                  <td>{moment(change.effective_at)}</td><td>{t(stateLabels[change.state])}</td><td>{change.reason}</td>
                  <td>{change.state === 'requested' && scope.approve && change.requested_by !== actor ? (
                    <div className="studio-actions">
                      <ActionForm inline action={`${api}changes/${change.id}/decide`} back={back} hidden={{ decision: 'approve' }} submit={t('act.approve')} />
                      <ActionForm inline action={`${api}changes/${change.id}/decide`} back={back} hidden={{ decision: 'reject' }} submit={t('act.refuse')} />
                    </div>
                  ) : change.decision_note ?? '—'}</td>
                </tr>
              ))}
            </Table>
          )}
          {scope.write && scope.status === 'active' && (
            <Editor summary={t('struct.ask_reorg')}>
              <ActionForm action={`${api}units/${scope.id}/reorganize`} back={back} submit={t('struct.submit_request')}
                confirm={t('struct.reorg_help')}>
                <label>{t('common.nature')}<select name="kind">
                  {Object.entries(changeLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                </select></label>
                <label>{t('struct.target_help')}<select name="targetId" defaultValue="">
                  <option value="">— aucune (fermeture) —</option>
                  {others.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select></label>
                <label>{t('struct.effective_utc')}<input type="datetime-local" name="effectiveAt" required /></label>
                <label className="studio-wide">{t('common.reason')}<textarea name="reason" required maxLength={1000} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
      )}
    </main>
  );
}
