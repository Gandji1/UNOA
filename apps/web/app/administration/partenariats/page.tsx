import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { b2bContexts, b2bOverview, contractStates, projectStates, requestKinds, requestStates, sponsorshipKinds } from '@/lib/b2b/store';
import { money } from '@/lib/finance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('par.heading') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/partenariats';
const api = '/api/v1/b2b/';
const today = (days = 0) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

export default async function PartenariatsAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await b2bOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('par.title')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('par.title')}</span>}</nav>;
  if (!data) {
    const scopes = await b2bContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('par.heading')}</h1><p>{t('common.pick_institution')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_institution')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const impact = data.impact;
  const cur = impact.currency ?? data.scope.currency ?? '';
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('par.eyebrow')}</p><h1>{t('par.heading_of', { scope: data.scope.label })}</h1>
        <p>{t('par.lead')}</p></section>
      {notice}
      <Panel title={t('par.impact')} id="impact">
        <ul className="admin-grid">
          <li><strong>{impact.contracts}</strong><span className="muted">{t('par.impact_agreements', { active: impact.active })}</span></li>
          <li><strong>{money(impact.contracted, cur)}</strong><span className="muted">{t('par.impact_money', { invoiced: money(impact.invoiced, cur), paid: money(impact.paid, cur) })}</span></li>
          <li><strong>{impact.participants}</strong><span className="muted">{t('par.impact_participants', { completed: impact.completed })}</span></li>
          <li><strong>{impact.delivered}/{impact.projects}</strong><span className="muted">{t('par.impact_projects', { rating: impact.rating !== null ? t('par.impact_rating', { rating: impact.rating }) : '' })}</span></li>
          <li><strong>{money(impact.awarded, cur)}</strong><span className="muted">{t('par.impact_awarded', { pledged: money(impact.pledged, cur) })}</span></li>
          <li><strong>{impact.registrations}</strong><span className="muted">{t('par.impact_forums', { contacts: impact.contacts })}</span></li>
        </ul>
      </Panel>
      <Panel title={t('par.requests')} id="demandes">
        {data.requests.length === 0 ? <p>{t('empty.no_request')}</p> : data.requests.map(request => (
          <div key={request.id} className="studio-panel">
            <h3>{request.title} — {request.company} <span className="muted">({t(requestKinds[request.kind])}{request.confidential ? ', confidentiel' : ''})</span> <Badge tone="info">{t(requestStates[request.state])}</Badge></h3>
            <p>{request.need}{request.participants ? ` · ${request.participants} participant(s)` : ''}</p>
            {can.manage && ['submitted', 'proposed'].includes(request.state) && (
              <Editor summary={request.proposals ? t('par.new_proposal') : t('par.write_proposal')}>
                <ActionForm action={api + 'proposals'} back={back} hidden={{ requestId: request.id }} submit={t('par.send_to_company')}>
                  <label className="studio-wide">{t('par.proposed_program')}<textarea name="program" required rows={4} maxLength={20000} /></label>
                  <label className="studio-wide">{t('par.quotation')}<textarea name="lines" required rows={3} placeholder="Formation ; 2 ; 150000" /></label>
                  <label>{t('common.currency_code')}<input name="currency" required defaultValue={data.scope.currency ?? ''} maxLength={3} /></label>
                  <label>{t('par.max_participants')}<input name="maxParticipants" inputMode="numeric" /></label>
                  <label>{t('par.valid_until')}<input type="date" name="validUntil" required defaultValue={today(30)} /></label>
                </ActionForm>
              </Editor>
            )}
            {can.manage && request.state === 'accepted' && !data.contracts.some(contract => contract.request_id === request.id) && (
              <Editor summary={t('par.make_agreement')}>
                <ActionForm action={api + 'contracts'} back={back} hidden={{ requestId: request.id }} submit={t('par.make_agreement')}>
                  <label>{t('par.amount_same')}<input name="totalMinor" required inputMode="numeric" /></label>
                  <label>{t('common.start')}<input type="date" name="startsOn" required defaultValue={today()} /></label>
                  <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
                  {request.kind === 'training' && <label>{t('par.training_session')}<select name="sessionId">{data.sessions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
                  <label className="studio-wide">{t('staff.clauses')}<textarea name="terms" required rows={5} maxLength={40000} /></label>
                  {request.kind === 'research' && <>
                    <label className="studio-wide">{t('par.intellectual_property')}<textarea name="ipClause" required rows={2} maxLength={8000} /></label>
                    <label className="studio-wide">{t('par.data_access')}<textarea name="dataAccess" required rows={2} maxLength={8000} /></label>
                  </>}
                </ActionForm>
              </Editor>
            )}
          </div>
        ))}
      </Panel>
      <Panel title={t('par.agreements')} id="conventions">
        {data.contracts.length === 0 ? <p>{t('empty.no_agreement')}</p> : data.contracts.map(contract => (
          <div key={contract.id} className="studio-panel">
            <h3>{contract.title} — {contract.company} <Badge tone={contract.state === 'active' ? 'ok' : 'info'}>{t(contractStates[contract.state])}</Badge>{contract.funding === 'interrupted' && <Badge tone="warn">{t('par.funding_stopped')}</Badge>}</h3>
            <p className="muted">{t('par.agreement_line', { kind: t(requestKinds[contract.kind]), amount: money(contract.total_minor, contract.currency), from: contract.starts_on, to: contract.ends_on, company: contract.company_signed_at ? t('firm.signed_f') : t('firm.to_sign'), institution: contract.institution_signed_at ? t('staff.signed_lc') : t('firm.to_sign') })}</p>
            {can.sign && contract.state === 'draft' && !contract.institution_signed_at && <ActionForm inline action={api + 'contract-sign'} back={back} hidden={{ contractId: contract.id, party: 'institution', sha256: contract.sha256 }} submit={t('staff.sign_for_institution')} />}
            {contract.invoices.length > 0 && <p>{t('par.invoices_prefix')} {contract.invoices.map(invoice => `${invoice.number} ${money(invoice.total_minor, invoice.currency)}${invoice.paid ? t('par.settled_suffix') : ''}`).join(' · ')}</p>}
            {can.invoice && contract.state === 'active' && contract.funding === 'ok' && (
              <ActionForm inline action={api + 'invoice'} back={back} hidden={{ contractId: contract.id }} submit={t('act.invoice')}>
                <input name="label" required placeholder={t('common.label')} aria-label={t('common.label')} maxLength={200} /><input name="amountMinor" required inputMode="numeric" placeholder={t('common.amount')} aria-label={t('common.amount')} />
                <input type="date" name="dueOn" required defaultValue={today(30)} aria-label={t('common.deadline')} />
              </ActionForm>
            )}
            {contract.participants.length > 0 && <p>{t('par.participants_prefix')} {contract.participants.map(row => t('par.participant_line', { name: row.name, state: row.accepted_at ? row.state ?? t('par.participant_enrolled') : row.declined_at ? t('par.participant_declined') : t('par.participant_pending') })).join(', ')}</p>}
            {can.manage && contract.state === 'active' && <>
              <ActionForm inline action={api + 'funding'} back={back} hidden={{ contractId: contract.id, funding: contract.funding === 'ok' ? 'interrupted' : 'ok' }} submit={contract.funding === 'ok' ? t('par.report_funding_stop') : t('par.funding_restored')}>
                {contract.funding === 'ok' && <input name="note" required placeholder={t('common.reason')} aria-label={t('common.reason')} maxLength={2000} />}
              </ActionForm>
              {['innovation', 'research'].includes(contract.kind) && contract.funding === 'ok' && (
                <Editor summary={t('par.new_project')}>
                  <ActionForm action={api + 'projects'} back={back} hidden={{ contractId: contract.id }} submit={t('par.create_project')}>
                    <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
                    <label className="studio-wide">{t('par.specification')}<textarea name="brief" required rows={3} maxLength={8000} /></label>
                    <label>{t('role.supervisor')}<select name="supervisorId">{data.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
                    <label className="studio-check"><input type="checkbox" name="confidential" defaultChecked /> {t('par.confidential')}</label>
                  </ActionForm>
                </Editor>
              )}
            </>}
            {can.sign && contract.state === 'active' && <ActionForm inline action={api + 'contract-close'} back={back} hidden={{ contractId: contract.id, state: 'completed' }} submit={t('par.close_agreement')} confirm={t('par.close_warning')} />}
          </div>
        ))}
      </Panel>
      <Panel title={t('common.projects')} id="projets">
        {data.projects.length === 0 ? <p>{t('empty.no_project')}</p> : <Table label={t('common.projects')} head={[t('common.project'), t('par.agreement'), t('role.supervisor'), t('common.state'), t('par.note')]}>
          {data.projects.map(item => <tr key={item.id}><td><a href={'/partenariats/projet?id=' + item.id}>{item.title}</a>{item.confidential ? ' 🔒' : ''}</td><td>{item.contract}</td><td>{item.supervisor}</td><td>{t(projectStates[item.state])}</td><td>{item.rating ?? '—'}</td></tr>)}
        </Table>}
      </Panel>
      <Panel title={t('par.sponsorship')} id="mecenat">
        {data.sponsorships.map(item => (
          <div key={item.id}><p><strong>{item.title}</strong> — {item.company} ({t(sponsorshipKinds[item.kind])}){t('par.sponsorship_line', { amount: money(item.amount_minor, item.currency), awarded: money(item.awarded ?? 0, item.currency) })}{item.state !== 'active' && <Badge tone="warn">{item.state === 'interrupted' ? t('par.interrupted_m') : t('par.finished_lc')}</Badge>}{!item.confirmed && <Badge tone="muted">{t('par.to_confirm')}</Badge>}</p>
            {can.manage && item.state === 'active' && item.confirmed && <ActionForm inline action={api + 'awards'} back={back} hidden={{ sponsorshipId: item.id }} submit={t('par.award')}><input name="login" required placeholder={t('par.beneficiary_id')} aria-label={t('par.beneficiary')} /><input name="amountMinor" required inputMode="numeric" placeholder={t('common.amount')} aria-label={t('common.amount')} /><input name="reason" required placeholder={t('common.reason')} aria-label={t('common.reason')} /></ActionForm>}
            {can.manage && item.state === 'active' && <ActionForm inline action={api + 'sponsorship-state'} back={back} hidden={{ sponsorshipId: item.id, state: 'interrupted' }} submit={t('act.interrupt')}><input name="note" required placeholder={t('common.reason')} aria-label={t('common.reason')} /></ActionForm>}</div>
        ))}
        {can.manage && data.companies.length > 0 && (
          <Editor summary={t('par.record_pledge')}>
            <ActionForm action={api + 'sponsorships'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('common.save')}>
              <label>{t('common.company')}<select name="companyId">{data.companies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>{t('common.nature')}<select name="kind">{Object.entries(sponsorshipKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
              <label>{t('common.amount')}<input name="amountMinor" required inputMode="numeric" /></label>
              <label>{t('common.currency_code')}<input name="currency" required defaultValue={data.scope.currency ?? ''} maxLength={3} /></label>
              <label className="studio-wide">{t('common.criteria')}<textarea name="criteria" rows={2} maxLength={4000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('nav.forums')} id="forums">
        {data.events.map(event => (
          <div key={event.id}><p><strong>{event.title}</strong> — {event.state === 'draft' ? 'brouillon' : event.state === 'published' ? t('par.published_lc') : 'clos'} · {event.registrations} inscrit(s)
            {can.manage && event.state !== 'closed' && <ActionForm inline action={api + 'event-state'} back={back} hidden={{ eventId: event.id, state: event.state === 'draft' ? 'published' : 'closed' }} submit={event.state === 'draft' ? t('common.publish') : t('act.close_item')} />}</p>
            <ul>{event.stands.map(stand => <li key={stand.id}>{stand.company} — {stand.state === 'pending' ? t('par.to_validate') : stand.state === 'approved' ? t('state.validated_lc') : t('state.refused_lc')} · {stand.contacts} contact(s)
              {can.manage && stand.state === 'pending' && !stand.own && <><ActionForm inline action={api + 'stand-decision'} back={back} hidden={{ standId: stand.id, decision: 'approved' }} submit={t('act.validate')} /><ActionForm inline action={api + 'stand-decision'} back={back} hidden={{ standId: stand.id, decision: 'refused' }} submit={t('act.refuse')} /></>}</li>)}</ul></div>
        ))}
        {can.manage && (
          <Editor summary={t('par.new_fair')}>
            <ActionForm action={api + 'events'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('common.create')}>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
              <label>{t('common.start_utc')}<input type="datetime-local" name="startsAt" required /></label>
              <label>{t('common.end_utc')}<input type="datetime-local" name="endsAt" required /></label>
              <label className="studio-wide">{t('common.description')}<textarea name="description" required rows={3} maxLength={8000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
    </main>
  );
}
