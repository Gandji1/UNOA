import type { Metadata } from 'next';
import { companyPartnerships, contractStates, projectStates, requestKinds, requestStates, sponsorshipKinds } from '@/lib/b2b/store';
import { money } from '@/lib/finance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Partenariats de l’entreprise' };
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
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/entreprise">Mon entreprise</a> › <span aria-current="page">Partenariats</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('common.company')}</p><h1>Partenariats avec l’établissement</h1>
        <p>Demande → proposition et devis → convention signée → formation, projet ou recherche → évaluation.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {companies.length === 0 && <p className="card-note">Réservé aux responsables et recruteurs d’une entreprise partenaire.</p>}
      {companies.map(company => {
        const owner = company.role === 'owner';
        return (
          <section key={company.id} className="studio-panel" aria-labelledby={'p-' + company.id}>
            <h2 id={'p-' + company.id}>{company.name}</h2>
            {company.state === 'approved' && (
              <Editor summary="Nouvelle demande">
                <ActionForm action={api + 'requests'} back={back} hidden={{ companyId: company.id }} submit="Envoyer la demande">
                  <label>{t('common.nature')}<select name="kind">{Object.entries(requestKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
                  <label className="studio-wide">Besoin<textarea name="need" required rows={4} maxLength={8000} /></label>
                  <label>Participants prévus<input name="participants" inputMode="numeric" /></label>
                  <label>Début souhaité<input type="date" name="desiredStart" /></label>
                  <label className="studio-check"><input type="checkbox" name="confidential" /> Confidentiel</label>
                </ActionForm>
              </Editor>
            )}
            <Panel title="Demandes et propositions" id={'d-' + company.id}>
              {company.requests.length === 0 ? <p>{t('empty.no_request')}</p> : company.requests.map(request => (
                <div key={request.id} className="studio-panel">
                  <h3>{request.title} <span className="muted">({requestKinds[request.kind]})</span> <Badge tone="info">{requestStates[request.state]}</Badge></h3>
                  {request.proposals.map(proposal => (
                    <div key={proposal.id}>
                      <p><strong>Proposition v{proposal.version}</strong> — {money(proposal.total_minor, proposal.currency)}, valable jusqu’au {proposal.valid_until} · {proposal.state === 'sent' ? 'à décider' : proposal.state === 'accepted' ? 'acceptée' : proposal.state === 'declined' ? t('state.refused_lc_f') : 'remplacée'}</p>
                      {proposal.state === 'sent' && <>
                        <p style={{ whiteSpace: 'pre-wrap' }}>{proposal.program}</p>
                        <ul>{proposal.lines.map((line, index) => <li key={index}>{line.label} : {line.quantity} × {money(line.unit_minor, proposal.currency)}</li>)}</ul>
                        {owner && <><ActionForm inline action={api + 'accept-proposal'} back={back} hidden={{ proposalId: proposal.id }} submit={t('act.accept')} />
                          <ActionForm inline action={api + 'decline-proposal'} back={back} hidden={{ proposalId: proposal.id }} submit={t('act.refuse')} /></>}
                      </>}
                    </div>
                  ))}
                  {owner && ['submitted', 'proposed'].includes(request.state) && <ActionForm inline action={api + 'cancel-request'} back={back} hidden={{ requestId: request.id }} submit="Annuler la demande" />}
                </div>
              ))}
            </Panel>
            <Panel title="Conventions" id={'c-' + company.id}>
              {company.contracts.length === 0 ? <p>{t('empty.no_agreement')}</p> : company.contracts.map(contract => (
                <div key={contract.id} className="studio-panel">
                  <h3>{contract.title} <Badge tone={contract.state === 'active' ? 'ok' : 'info'}>{contractStates[contract.state]}</Badge>{contract.funding === 'interrupted' && <Badge tone="warn">Financement interrompu</Badge>}</h3>
                  <p className="muted">{money(contract.total_minor, contract.currency)} · {contract.starts_on} → {contract.ends_on}{contract.funding_note ? ' · ' + contract.funding_note : ''}</p>
                  {contract.state === 'draft' && <>
                    <pre className="agreement">{contract.terms}{contract.ip_clause ? '\n\nPropriété intellectuelle : ' + contract.ip_clause : ''}{contract.data_access ? '\n\nAccès aux données : ' + contract.data_access : ''}</pre>
                    {owner && !contract.company_signed_at && <ActionForm inline action={api + 'contract-sign'} back={back} hidden={{ contractId: contract.id, party: 'company', sha256: contract.sha256 }} submit="Signer pour l’entreprise" />}
                  </>}
                  {contract.invoices.length > 0 && <p>Factures : {contract.invoices.map(invoice => `${invoice.number} (${money(invoice.total_minor, invoice.currency)}${invoice.paid ? ', réglée' : ''})`).join(' · ')} — <a href="/finances">payer</a></p>}
                  {contract.kind === 'training' && contract.state === 'active' && <>
                    <Table label="Collaborateurs" head={['Collaborateur', 'Accord', t('common.progress')]}>
                      {contract.participants.map(row => <tr key={row.id}><td>{row.name}</td><td>{row.accepted_at ? 'accepté' : row.declined_at ? t('state.refused_lc') : 'en attente'}</td><td>{row.state ? `${row.state === 'completed' ? 'réussie' : 'en cours'} · ${row.modules} module(s)` : '—'}</td></tr>)}
                    </Table>
                    {owner && <ActionForm inline action={api + 'participants'} back={back} hidden={{ contractId: contract.id }} submit="Inscrire un collaborateur"><input name="login" required placeholder="Identifiant du collaborateur" aria-label="Identifiant du collaborateur" /></ActionForm>}
                  </>}
                </div>
              ))}
            </Panel>
            {company.projects.length > 0 && <Panel title={t('common.projects')} id={'j-' + company.id}><ul>{company.projects.map(item => <li key={item.id}><a href={'/partenariats/projet?id=' + item.id}>{item.title}</a> — {projectStates[item.state]} · {item.deliverables} livrable(s)</li>)}</ul></Panel>}
            {company.sponsorships.length > 0 && <Panel title="Mécénat et bourses" id={'m-' + company.id}><ul>{company.sponsorships.map(item => <li key={item.id}>{sponsorshipKinds[item.kind]} — {item.title} : {money(item.amount_minor, item.currency)}, attribué {money(item.awarded ?? 0, item.currency)}
              {item.state === 'interrupted' && <Badge tone="warn">interrompu</Badge>}{!item.confirmed && owner && <ActionForm inline action={api + 'sponsor-confirm'} back={back} hidden={{ sponsorshipId: item.id }} submit="Confirmer l’engagement" />}</li>)}</ul></Panel>}
            <Panel title={t('nav.forums')} id={'f-' + company.id}>
              {company.stands.map(stand => <div key={stand.id}><p><strong>{stand.event}</strong> — stand {stand.state === 'approved' ? t('state.validated_lc') : stand.state === 'pending' ? 'en attente de validation' : t('state.refused_lc')}</p>
                {stand.contacts.length > 0 && <ul>{stand.contacts.map((contact, index) => <li key={index}>{contact.name} : {contact.message}</li>)}</ul>}</div>)}
              {company.events.map(event => (
                <Editor key={event.id} summary={'Demander un stand : ' + event.title}>
                  <ActionForm action={api + 'stands'} back={back} hidden={{ companyId: company.id, eventId: event.id }} submit="Demander le stand">
                    <label className="studio-wide">Présentation<textarea name="pitch" required rows={3} maxLength={4000} /></label>
                    <label>Lien de rencontre<input name="meetingUrl" type="url" placeholder="https://" /></label>
                    {company.offers.length > 0 && <label>Offres présentées<select name="opportunities" multiple>{company.offers.map(offer => <option key={offer.id} value={offer.id}>{offer.title}</option>)}</select></label>}
                  </ActionForm>
                </Editor>
              ))}
              {company.stands.length === 0 && company.events.length === 0 && <p>Aucun forum ouvert.</p>}
            </Panel>
          </section>
        );
      })}
    </main>
  );
}
