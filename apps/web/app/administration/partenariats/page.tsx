import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { b2bContexts, b2bOverview, contractStates, projectStates, requestKinds, requestStates, sponsorshipKinds } from '@/lib/b2b/store';
import { money } from '@/lib/finance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Partenariats entreprises' };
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
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>Partenariats</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">Partenariats</span>}</nav>;
  if (!data) {
    const scopes = await b2bContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>Partenariats entreprises</h1><p>{t('common.pick_institution')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_institution')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const impact = data.impact;
  const cur = impact.currency ?? 'XOF';
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">Services aux entreprises</p><h1>Partenariats — {data.scope.label}</h1>
        <p>Formations sur mesure, missions d’innovation, recherche appliquée, mécénat et bourses, forums emplois.</p></section>
      {notice}
      <Panel title="Impact" id="impact">
        <ul className="admin-grid">
          <li><strong>{impact.contracts}</strong><span className="muted">conventions, dont {impact.active} en cours</span></li>
          <li><strong>{money(impact.contracted, cur)}</strong><span className="muted">contractés · {money(impact.invoiced, cur)} facturés · {money(impact.paid, cur)} réglés</span></li>
          <li><strong>{impact.participants}</strong><span className="muted">collaborateurs formés ({impact.completed} réussites)</span></li>
          <li><strong>{impact.delivered}/{impact.projects}</strong><span className="muted">projets livrés{impact.rating !== null ? ` · note moyenne ${impact.rating}/5` : ''}</span></li>
          <li><strong>{money(impact.awarded, cur)}</strong><span className="muted">attribués sur {money(impact.pledged, cur)} engagés</span></li>
          <li><strong>{impact.registrations}</strong><span className="muted">inscrits aux forums · {impact.contacts} contacts</span></li>
        </ul>
      </Panel>
      <Panel title="Demandes" id="demandes">
        {data.requests.length === 0 ? <p>{t('empty.no_request')}</p> : data.requests.map(request => (
          <div key={request.id} className="studio-panel">
            <h3>{request.title} — {request.company} <span className="muted">({requestKinds[request.kind]}{request.confidential ? ', confidentiel' : ''})</span> <Badge tone="info">{requestStates[request.state]}</Badge></h3>
            <p>{request.need}{request.participants ? ` · ${request.participants} participant(s)` : ''}</p>
            {can.manage && ['submitted', 'proposed'].includes(request.state) && (
              <Editor summary={request.proposals ? 'Nouvelle version de la proposition' : 'Rédiger la proposition et le devis'}>
                <ActionForm action={api + 'proposals'} back={back} hidden={{ requestId: request.id }} submit="Envoyer à l’entreprise">
                  <label className="studio-wide">Programme proposé<textarea name="program" required rows={4} maxLength={20000} /></label>
                  <label className="studio-wide">Devis (une ligne : « Libellé ; quantité ; prix unitaire »)<textarea name="lines" required rows={3} placeholder="Formation ; 2 ; 150000" /></label>
                  <label>{t('common.currency_code')}<input name="currency" required defaultValue="XOF" maxLength={3} /></label>
                  <label>Participants maximum<input name="maxParticipants" inputMode="numeric" /></label>
                  <label>Valable jusqu’au<input type="date" name="validUntil" required defaultValue={today(30)} /></label>
                </ActionForm>
              </Editor>
            )}
            {can.manage && request.state === 'accepted' && !data.contracts.some(contract => contract.request_id === request.id) && (
              <Editor summary="Établir la convention">
                <ActionForm action={api + 'contracts'} back={back} hidden={{ requestId: request.id }} submit="Établir la convention">
                  <label>Montant (identique à la proposition acceptée)<input name="totalMinor" required inputMode="numeric" /></label>
                  <label>{t('common.start')}<input type="date" name="startsOn" required defaultValue={today()} /></label>
                  <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
                  {request.kind === 'training' && <label>Session de formation<select name="sessionId">{data.sessions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
                  <label className="studio-wide">Clauses<textarea name="terms" required rows={5} maxLength={40000} /></label>
                  {request.kind === 'research' && <>
                    <label className="studio-wide">Propriété intellectuelle<textarea name="ipClause" required rows={2} maxLength={8000} /></label>
                    <label className="studio-wide">Accès aux données<textarea name="dataAccess" required rows={2} maxLength={8000} /></label>
                  </>}
                </ActionForm>
              </Editor>
            )}
          </div>
        ))}
      </Panel>
      <Panel title="Conventions" id="conventions">
        {data.contracts.length === 0 ? <p>{t('empty.no_agreement')}</p> : data.contracts.map(contract => (
          <div key={contract.id} className="studio-panel">
            <h3>{contract.title} — {contract.company} <Badge tone={contract.state === 'active' ? 'ok' : 'info'}>{contractStates[contract.state]}</Badge>{contract.funding === 'interrupted' && <Badge tone="warn">Financement interrompu</Badge>}</h3>
            <p className="muted">{requestKinds[contract.kind]} · {money(contract.total_minor, contract.currency)} · {contract.starts_on} → {contract.ends_on} · entreprise {contract.company_signed_at ? 'signée' : 'à signer'}, établissement {contract.institution_signed_at ? 'signé' : 'à signer'}</p>
            {can.sign && contract.state === 'draft' && !contract.institution_signed_at && <ActionForm inline action={api + 'contract-sign'} back={back} hidden={{ contractId: contract.id, party: 'institution', sha256: contract.sha256 }} submit="Signer pour l’établissement" />}
            {contract.invoices.length > 0 && <p>Factures : {contract.invoices.map(invoice => `${invoice.number} ${money(invoice.total_minor, invoice.currency)}${invoice.paid ? ' (réglée)' : ''}`).join(' · ')}</p>}
            {can.invoice && contract.state === 'active' && contract.funding === 'ok' && (
              <ActionForm inline action={api + 'invoice'} back={back} hidden={{ contractId: contract.id }} submit={t('act.invoice')}>
                <input name="label" required placeholder={t('common.label')} aria-label={t('common.label')} maxLength={200} /><input name="amountMinor" required inputMode="numeric" placeholder={t('common.amount')} aria-label={t('common.amount')} />
                <input type="date" name="dueOn" required defaultValue={today(30)} aria-label={t('common.deadline')} />
              </ActionForm>
            )}
            {contract.participants.length > 0 && <p>Collaborateurs : {contract.participants.map(row => `${row.name} (${row.accepted_at ? row.state ?? 'inscrit' : row.declined_at ? 'refus' : 'en attente'})`).join(', ')}</p>}
            {can.manage && contract.state === 'active' && <>
              <ActionForm inline action={api + 'funding'} back={back} hidden={{ contractId: contract.id, funding: contract.funding === 'ok' ? 'interrupted' : 'ok' }} submit={contract.funding === 'ok' ? 'Signaler une interruption du financement' : 'Financement rétabli'}>
                {contract.funding === 'ok' && <input name="note" required placeholder={t('common.reason')} aria-label={t('common.reason')} maxLength={2000} />}
              </ActionForm>
              {['innovation', 'research'].includes(contract.kind) && contract.funding === 'ok' && (
                <Editor summary="Créer un projet étudiant">
                  <ActionForm action={api + 'projects'} back={back} hidden={{ contractId: contract.id }} submit="Créer le projet">
                    <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
                    <label className="studio-wide">Cahier des charges<textarea name="brief" required rows={3} maxLength={8000} /></label>
                    <label>{t('role.supervisor')}<select name="supervisorId">{data.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
                    <label className="studio-check"><input type="checkbox" name="confidential" defaultChecked /> Confidentiel</label>
                  </ActionForm>
                </Editor>
              )}
            </>}
            {can.sign && contract.state === 'active' && <ActionForm inline action={api + 'contract-close'} back={back} hidden={{ contractId: contract.id, state: 'completed' }} submit="Clore la convention" confirm="La convention sera marquée terminée." />}
          </div>
        ))}
      </Panel>
      <Panel title={t('common.projects')} id="projets">
        {data.projects.length === 0 ? <p>{t('empty.no_project')}</p> : <Table label={t('common.projects')} head={[t('common.project'), 'Convention', t('role.supervisor'), t('common.state'), 'Note']}>
          {data.projects.map(item => <tr key={item.id}><td><a href={'/partenariats/projet?id=' + item.id}>{item.title}</a>{item.confidential ? ' 🔒' : ''}</td><td>{item.contract}</td><td>{item.supervisor}</td><td>{projectStates[item.state]}</td><td>{item.rating ?? '—'}</td></tr>)}
        </Table>}
      </Panel>
      <Panel title="Mécénat, parrainages et bourses" id="mecenat">
        {data.sponsorships.map(item => (
          <div key={item.id}><p><strong>{item.title}</strong> — {item.company} ({sponsorshipKinds[item.kind]}) : {money(item.amount_minor, item.currency)}, attribué {money(item.awarded ?? 0, item.currency)} {item.state !== 'active' && <Badge tone="warn">{item.state === 'interrupted' ? 'interrompu' : 'terminé'}</Badge>}{!item.confirmed && <Badge tone="muted">à confirmer par l’entreprise</Badge>}</p>
            {can.manage && item.state === 'active' && item.confirmed && <ActionForm inline action={api + 'awards'} back={back} hidden={{ sponsorshipId: item.id }} submit="Attribuer"><input name="login" required placeholder="Identifiant du bénéficiaire" aria-label="Bénéficiaire" /><input name="amountMinor" required inputMode="numeric" placeholder={t('common.amount')} aria-label={t('common.amount')} /><input name="reason" required placeholder={t('common.reason')} aria-label={t('common.reason')} /></ActionForm>}
            {can.manage && item.state === 'active' && <ActionForm inline action={api + 'sponsorship-state'} back={back} hidden={{ sponsorshipId: item.id, state: 'interrupted' }} submit={t('act.interrupt')}><input name="note" required placeholder={t('common.reason')} aria-label={t('common.reason')} /></ActionForm>}</div>
        ))}
        {can.manage && data.companies.length > 0 && (
          <Editor summary="Enregistrer un engagement">
            <ActionForm action={api + 'sponsorships'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('common.save')}>
              <label>{t('common.company')}<select name="companyId">{data.companies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>{t('common.nature')}<select name="kind">{Object.entries(sponsorshipKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
              <label>{t('common.amount')}<input name="amountMinor" required inputMode="numeric" /></label>
              <label>{t('common.currency_code')}<input name="currency" required defaultValue="XOF" maxLength={3} /></label>
              <label className="studio-wide">{t('common.criteria')}<textarea name="criteria" rows={2} maxLength={4000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('nav.forums')} id="forums">
        {data.events.map(event => (
          <div key={event.id}><p><strong>{event.title}</strong> — {event.state === 'draft' ? 'brouillon' : event.state === 'published' ? 'publié' : 'clos'} · {event.registrations} inscrit(s)
            {can.manage && event.state !== 'closed' && <ActionForm inline action={api + 'event-state'} back={back} hidden={{ eventId: event.id, state: event.state === 'draft' ? 'published' : 'closed' }} submit={event.state === 'draft' ? t('common.publish') : t('act.close_item')} />}</p>
            <ul>{event.stands.map(stand => <li key={stand.id}>{stand.company} — {stand.state === 'pending' ? 'à valider' : stand.state === 'approved' ? t('state.validated_lc') : t('state.refused_lc')} · {stand.contacts} contact(s)
              {can.manage && stand.state === 'pending' && !stand.own && <><ActionForm inline action={api + 'stand-decision'} back={back} hidden={{ standId: stand.id, decision: 'approved' }} submit={t('act.validate')} /><ActionForm inline action={api + 'stand-decision'} back={back} hidden={{ standId: stand.id, decision: 'refused' }} submit={t('act.refuse')} /></>}</li>)}</ul></div>
        ))}
        {can.manage && (
          <Editor summary="Créer un forum">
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
