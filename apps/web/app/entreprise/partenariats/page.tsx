import type { Metadata } from 'next';
import { companyPartnerships, contractStates, projectStates, requestKinds, requestStates, sponsorshipKinds } from '@/lib/b2b/store';
import { money } from '@/lib/finance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cpar.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/b2b/';
const back = '/entreprise/partenariats';

export default async function Partenariats({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const { companies } = await companyPartnerships(settings, actor);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/entreprise">{t('cpar.eyebrow')}</a> › <span aria-current="page">{t('par.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('common.company')}</p><h1>{t('cpar.heading')}</h1>
        <p>{t('cpar.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {companies.length === 0 && <p className="card-note">{t('cpar.reserved')}</p>}
      {companies.map(company => {
        const owner = company.role === 'owner';
        return (
          <section key={company.id} className="studio-panel" aria-labelledby={'p-' + company.id}>
            <h2 id={'p-' + company.id}>{company.name}</h2>
            {company.state === 'approved' && (
              <Editor summary={t('cpar.new_request')}>
                <ActionForm action={api + 'requests'} back={back} hidden={{ companyId: company.id }} submit={t('cpar.send_request')}>
                  <label>{t('common.nature')}<select name="kind">{Object.entries(requestKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                  <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
                  <label className="studio-wide">{t('cpar.need')}<textarea name="need" required rows={4} maxLength={8000} /></label>
                  <label>{t('cpar.participants_expected')}<input name="participants" inputMode="numeric" /></label>
                  <label>{t('cpar.wanted_start')}<input type="date" name="desiredStart" /></label>
                  <label className="studio-check"><input type="checkbox" name="confidential" /> {t('par.confidential')}</label>
                </ActionForm>
              </Editor>
            )}
            <Panel title={t('cpar.requests')} id={'d-' + company.id}>
              {company.requests.length === 0 ? <p>{t('empty.no_request')}</p> : company.requests.map(request => (
                <div key={request.id} className="studio-panel">
                  <h3>{request.title} <span className="muted">({t(requestKinds[request.kind])})</span> <Badge tone="info">{t(requestStates[request.state])}</Badge></h3>
                  {request.proposals.map(proposal => (
                    <div key={proposal.id}>
                      <p><strong>{t('cpar.proposal_version', { version: proposal.version })}</strong>{t('cpar.proposal_line', { amount: money(proposal.total_minor, proposal.currency), until: proposal.valid_until, state: proposal.state === 'sent' ? t('cpar.to_decide') : proposal.state === 'accepted' ? t('cpar.accepted_f') : proposal.state === 'declined' ? t('state.refused_lc_f') : t('cpar.replaced_f') })}</p>
                      {proposal.state === 'sent' && <>
                        <p style={{ whiteSpace: 'pre-wrap' }}>{proposal.program}</p>
                        <ul>{proposal.lines.map((line, index) => <li key={index}>{line.label} : {line.quantity} × {money(line.unit_minor, proposal.currency)}</li>)}</ul>
                        {owner && <><ActionForm inline action={api + 'accept-proposal'} back={back} hidden={{ proposalId: proposal.id }} submit={t('act.accept')} />
                          <ActionForm inline action={api + 'decline-proposal'} back={back} hidden={{ proposalId: proposal.id }} submit={t('act.refuse')} /></>}
                      </>}
                    </div>
                  ))}
                  {owner && ['submitted', 'proposed'].includes(request.state) && <ActionForm inline action={api + 'cancel-request'} back={back} hidden={{ requestId: request.id }} submit={t('cpar.cancel_request')} />}
                </div>
              ))}
            </Panel>
            <Panel title={t('par.agreements')} id={'c-' + company.id}>
              {company.contracts.length === 0 ? <p>{t('empty.no_agreement')}</p> : company.contracts.map(contract => (
                <div key={contract.id} className="studio-panel">
                  <h3>{contract.title} <Badge tone={contract.state === 'active' ? 'ok' : 'info'}>{t(contractStates[contract.state])}</Badge>{contract.funding === 'interrupted' && <Badge tone="warn">{t('par.funding_stopped')}</Badge>}</h3>
                  <p className="muted">{money(contract.total_minor, contract.currency)} · {contract.starts_on} → {contract.ends_on}{contract.funding_note ? ' · ' + contract.funding_note : ''}</p>
                  {contract.state === 'draft' && <>
                    <pre className="agreement">{contract.terms}{contract.ip_clause ? '\n\n' + t('cpar.ip_prefix') + contract.ip_clause : ''}{contract.data_access ? '\n\n' + t('cpar.data_prefix') + contract.data_access : ''}</pre>
                    {owner && !contract.company_signed_at && <ActionForm inline action={api + 'contract-sign'} back={back} hidden={{ contractId: contract.id, party: 'company', sha256: contract.sha256 }} submit={t('cpar.sign_for_company')} />}
                  </>}
                  {contract.invoices.length > 0 && <p>{t('cpar.invoices_prefix')} {contract.invoices.map(invoice => t('cpar.invoice_line', { number: invoice.number, amount: money(invoice.total_minor, invoice.currency), paid: invoice.paid ? t('cpar.settled_suffix') : '' })).join(' · ')} — <a href="/finances">{t('cpar.pay')}</a></p>}
                  {contract.kind === 'training' && contract.state === 'active' && <>
                    <Table label={t('cpar.staff')} head={[t('cpar.employee'), t('cpar.consent'), t('common.progress')]}>
                      {contract.participants.map(row => <tr key={row.id}><td>{row.name}</td><td>{row.accepted_at ? t('cpar.accepted_m') : row.declined_at ? t('state.refused_lc') : t('cpar.awaiting')}</td><td>{row.state ? t('cpar.progress_line', { state: row.state === 'completed' ? t('cpar.passed_f') : t('cpar.in_progress_f'), modules: row.modules }) : '—'}</td></tr>)}
                    </Table>
                    {owner && <ActionForm inline action={api + 'participants'} back={back} hidden={{ contractId: contract.id }} submit={t('cpar.enrol_employee')}><input name="login" required placeholder={t('cpar.employee_id')} aria-label={t('cpar.employee_id')} /></ActionForm>}
                  </>}
                </div>
              ))}
            </Panel>
            {company.projects.length > 0 && <Panel title={t('common.projects')} id={'j-' + company.id}><ul>{company.projects.map(item => <li key={item.id}><a href={'/partenariats/projet?id=' + item.id}>{item.title}</a> — {t(projectStates[item.state])} · {t('cpar.deliverables', { count: item.deliverables })}</li>)}</ul></Panel>}
            {company.sponsorships.length > 0 && <Panel title={t('cpar.sponsorship')} id={'m-' + company.id}><ul>{company.sponsorships.map(item => <li key={item.id}>{t(sponsorshipKinds[item.kind])} — {item.title}{t('cpar.sponsorship_line', { amount: money(item.amount_minor, item.currency), awarded: money(item.awarded ?? 0, item.currency) })}
              {item.state === 'interrupted' && <Badge tone="warn">{t('cpar.interrupted_m')}</Badge>}{!item.confirmed && owner && <ActionForm inline action={api + 'sponsor-confirm'} back={back} hidden={{ sponsorshipId: item.id }} submit={t('cpar.confirm_pledge')} />}</li>)}</ul></Panel>}
            <Panel title={t('nav.forums')} id={'f-' + company.id}>
              {company.stands.map(stand => <div key={stand.id}><p><strong>{stand.event}</strong> — {t('cpar.stand_line', { state: stand.state === 'approved' ? t('state.validated_lc') : stand.state === 'pending' ? t('cpar.stand_pending') : t('state.refused_lc') })}</p>
                {stand.contacts.length > 0 && <ul>{stand.contacts.map((contact, index) => <li key={index}>{t('cpar.contact_line', { name: contact.name, message: contact.message })}</li>)}</ul>}</div>)}
              {company.events.map(event => (
                <Editor key={event.id} summary={t('cpar.request_stand_prefix') + event.title}>
                  <ActionForm action={api + 'stands'} back={back} hidden={{ companyId: company.id, eventId: event.id }} submit={t('cpar.request_stand')}>
                    <label className="studio-wide">{t('cpar.presentation')}<textarea name="pitch" required rows={3} maxLength={4000} /></label>
                    <label>{t('cpar.meeting_link')}<input name="meetingUrl" type="url" placeholder="https://" /></label>
                    {company.offers.length > 0 && <label>{t('cpar.offers_shown')}<select name="opportunities" multiple>{company.offers.map(offer => <option key={offer.id} value={offer.id}>{offer.title}</option>)}</select></label>}
                  </ActionForm>
                </Editor>
              ))}
              {company.stands.length === 0 && company.events.length === 0 && <p>{t('cpar.no_fair')}</p>}
            </Panel>
          </section>
        );
      })}
    </main>
  );
}
