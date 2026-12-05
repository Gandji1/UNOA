import 'server-only';
import { createHash } from 'node:crypto';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { boundedText, choice, day, ensure, flag, https, integer, list, optional, Problem, text, utcTime, uuid, type Input } from '@/lib/shared/validation';
import { audit, transaction, type Queryable } from '@/lib/server/db';
import { dispatch } from '@/lib/notifications/store';
import { memberRole } from '@/lib/companies/store';
import { issueLinesInvoice, money } from '@/lib/finance/store';
import type { Key } from '@unoa/domain/i18n';

// Services to companies (module B2B): request → proposal and quote → agreement
// signed on the accepted proposal → missions (training of sponsored employees,
// student innovation projects, applied research) → evaluation; invoices tied to
// the agreement; patronage and scholarships; career fairs with virtual stands.

export const requestKinds: Record<string, Key> = { training: 'par.request_kinds.training', innovation: 'par.request_kinds.innovation', research: 'par.request_kinds.research' };
export const requestStates: Record<string, Key> = { submitted: 'par.request_states.submitted', proposed: 'par.request_states.proposed', accepted: 'par.request_states.accepted', declined: 'par.request_states.declined', cancelled: 'par.request_states.cancelled' };
export const contractStates: Record<string, Key> = { draft: 'par.contract_states.draft', active: 'par.project_states.in_progress', completed: 'par.contract_states.completed', terminated: 'par.contract_states.terminated' };
export const projectStates: Record<string, Key> = { open: 'par.project_states.open', in_progress: 'par.project_states.in_progress', delivered: 'par.project_states.delivered', evaluated: 'par.project_states.evaluated' };
export const sponsorshipKinds: Record<string, Key> = { patronage: 'par.sponsorship_kinds.patronage', sponsorship: 'par.sponsorship_kinds.sponsorship', scholarship: 'par.sponsorship_kinds.scholarship' };
export const contactStatement = 'J’accepte de transmettre mon nom et mon message à cette entreprise pour qu’elle me recontacte.';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

type Right = 'read' | 'manage' | 'sign';
async function rights(store: Queryable, actor: string, scopeId: string) {
  const { rows } = await store.query<Record<Right, boolean>>(`SELECT unoa.has_scope_permission($1, 'b2b.read', $2) AS read, unoa.has_scope_permission($1, 'b2b.manage', $2) AS manage,
    unoa.has_scope_permission($1, 'b2b.sign', $2) AS sign`, [actor, scopeId]);
  return rows[0];
}
async function requireRight(store: Queryable, actor: string, scopeId: string, right: Right) {
  const granted = await rights(store, actor, scopeId);
  ensure(granted?.[right], 403, 'Action réservée aux responsables des partenariats');
  return granted;
}
async function companyOfActor(store: Queryable, actor: string, companyId: string, roles: string[]) {
  const { rows: [company] } = await store.query<{ id: string; scope_id: string; name: string; state: string }>('SELECT id, scope_id, name, state FROM unoa.company WHERE id = $1', [uuid(companyId)]);
  ensure(company, 404, 'Entreprise introuvable');
  ensure(roles.includes(await memberRole(store, actor, company.id) ?? ''), 403, 'Action réservée au responsable de l’entreprise');
  ensure(company.state === 'approved', 422, 'Entreprise non approuvée par l’établissement');
  return company;
}
async function owners(store: Queryable, companyId: string) {
  const { rows } = await store.query<{ account_id: string }>("SELECT account_id FROM unoa.company_member WHERE company_id = $1 AND role = 'owner' AND removed_at IS NULL ORDER BY added_at", [companyId]);
  return rows.map(row => row.account_id);
}
async function accountByLogin(store: Queryable, login: unknown) {
  const value = boundedText(login, 120, 'Identifiant').trim().toLowerCase();
  const { rows: [person] } = await store.query<{ account_id: string }>(`SELECT credential.account_id FROM unoa.local_credential AS credential JOIN unoa.account ON account.id = credential.account_id
    WHERE credential.login = $1 AND account.disabled_at IS NULL`, [value]);
  ensure(person, 404, 'Aucun compte actif avec cet identifiant');
  return person.account_id;
}

interface RequestRow { id: string; scope_id: string; company_id: string; kind: string; title: string; state: string; confidential: boolean }
async function requestOf(store: Queryable, id: unknown) {
  const { rows } = await store.query<RequestRow>('SELECT id, scope_id, company_id, kind, title, state, confidential FROM unoa.b2b_request WHERE id = $1 FOR UPDATE', [uuid(id)]);
  ensure(rows[0], 404, 'Demande introuvable');
  return rows[0];
}
interface ContractRow { id: string; request_id: string; proposal_id: string; company_id: string; scope_id: string; kind: string; title: string; state: string; funding: string; sha256: string;
  total_minor: string; currency: string; max_participants: number | null; session_id: string | null; company_signed_by: string | null; institution_signed_by: string | null;
  company_signed_at: Date | null; institution_signed_at: Date | null }
async function contractOf(store: Queryable, id: unknown) {
  const { rows } = await store.query<ContractRow>('SELECT * FROM unoa.b2b_contract WHERE id = $1 FOR UPDATE', [uuid(id)]);
  ensure(rows[0], 404, 'Convention introuvable');
  return rows[0];
}
function running(contract: ContractRow) {
  ensure(contract.state === 'active', 409, 'Convention non signée ou terminée');
  ensure(contract.funding === 'ok', 422, 'Financement interrompu : action suspendue jusqu’à son rétablissement');
}
interface ProjectRow { id: string; contract_id: string; title: string; confidential: boolean; supervisor_id: string; state: string; company_id: string; scope_id: string }
async function projectOf(store: Queryable, id: unknown) {
  const { rows } = await store.query<ProjectRow>(`SELECT project.id, project.contract_id, project.title, project.confidential, project.supervisor_id, project.state, contract.company_id, contract.scope_id
    FROM unoa.b2b_project AS project JOIN unoa.b2b_contract AS contract ON contract.id = project.contract_id WHERE project.id = $1 FOR UPDATE OF project`, [uuid(id)]);
  ensure(rows[0], 404, 'Projet introuvable');
  return rows[0];
}
async function canReadProject(store: Queryable, actor: string, project: ProjectRow) {
  if (project.supervisor_id === actor) return true;
  if ((await store.query('SELECT 1 FROM unoa.b2b_project_member WHERE project_id = $1 AND account_id = $2', [project.id, actor])).rows[0]) return true;
  if (await memberRole(store, actor, project.company_id)) return true;
  return !!(await rights(store, actor, project.scope_id))?.read;
}

function linesOf(input: unknown) {
  const rows = String(boundedText(input, 8000, 'Lignes du devis')).split('\n').map(line => line.trim()).filter(Boolean);
  ensure(rows.length >= 1 && rows.length <= 50, 400, 'Entre 1 et 50 lignes');
  return rows.map(row => {
    const parts = row.split(';').map(part => part.trim());
    ensure(parts.length === 3, 400, 'Ligne attendue : « Libellé ; quantité ; prix unitaire »');
    const quantity = Number(parts[1]); const unit = Number(parts[2].replace(/\s/g, '').replace(',', '.'));
    ensure(parts[0].length >= 2 && parts[0].length <= 200 && Number.isInteger(quantity) && quantity >= 1 && quantity <= 1000 && Number.isFinite(unit) && unit > 0 && unit <= 1e12, 400, 'Ligne de devis invalide : ' + row.slice(0, 60));
    return { label: parts[0], quantity, unit_minor: Math.round(unit) };
  });
}

// ------------------------------------------------------------------ actions

export async function b2bAction(settings: IamSettings, actor: string, action: string, input: Input, correlation: string) {
  return transaction(settings, 'unoa.b2b.' + action, async store => {
    switch (action) {
      // ---- company side
      case 'requests': {
        const company = await companyOfActor(store, actor, String(input.companyId ?? ''), ['owner', 'recruiter']);
        const kind = choice(input.kind, ['training', 'innovation', 'research'] as const, 'Nature');
        const need = boundedText(input.need, 8000, 'Besoin');
        ensure(need.trim().length >= 20, 400, 'Décrivez le besoin (20 caractères au moins)');
        const { rows } = await store.query<{ id: string }>(`INSERT INTO unoa.b2b_request(scope_id, company_id, kind, title, need, participants, desired_start, confidential, created_by)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, [company.scope_id, company.id, kind, boundedText(input.title, 300, 'Intitulé'), need,
          optional(input.participants, value => integer(value, 'Participants', 1, 10000)), optional(input.desiredStart, value => day(value, 'Début souhaité')), flag(input.confidential), actor]);
        await audit(store, actor, company.scope_id, 'b2b.request', correlation, rows[0].id);
        return { requestId: rows[0].id };
      }
      case 'cancel-request': {
        const request = await requestOf(store, input.requestId);
        await companyOfActor(store, actor, request.company_id, ['owner']);
        ensure(['submitted', 'proposed'].includes(request.state), 409, 'Demande déjà conclue');
        await store.query("UPDATE unoa.b2b_request SET state = 'cancelled' WHERE id = $1", [request.id]);
        await store.query("UPDATE unoa.b2b_proposal SET state = 'superseded' WHERE request_id = $1 AND state = 'sent'", [request.id]);
        return {};
      }
      case 'accept-proposal': case 'decline-proposal': {
        const { rows: [proposal] } = await store.query<{ id: string; request_id: string; state: string; valid_until: string }>('SELECT id, request_id, state, valid_until::text FROM unoa.b2b_proposal WHERE id = $1 FOR UPDATE', [uuid(input.proposalId)]);
        ensure(proposal, 404, 'Proposition introuvable');
        const request = await requestOf(store, proposal.request_id);
        await companyOfActor(store, actor, request.company_id, ['owner']);
        ensure(proposal.state === 'sent' && request.state === 'proposed', 409, 'Proposition déjà traitée ou remplacée');
        const accepted = action === 'accept-proposal';
        if (accepted) ensure(proposal.valid_until >= new Date().toISOString().slice(0, 10), 422, 'Proposition expirée : demandez une nouvelle version');
        await store.query('UPDATE unoa.b2b_proposal SET state = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1',
          [proposal.id, accepted ? 'accepted' : 'declined', actor, optional(input.note, text(2000, 'Observation'))]);
        await store.query('UPDATE unoa.b2b_request SET state = $2 WHERE id = $1', [request.id, accepted ? 'accepted' : 'declined']);
        await audit(store, actor, request.scope_id, 'b2b.proposal_' + (accepted ? 'accepted' : 'declined'), correlation, proposal.id);
        return {};
      }
      case 'contract-sign': {
        const contract = await contractOf(store, input.contractId);
        ensure(contract.state === 'draft', 409, 'Convention déjà signée');
        ensure(input.sha256 === contract.sha256, 409, 'La convention a changé : relisez-la avant de signer');
        const party = choice(input.party, ['company', 'institution'] as const, 'Partie');
        if (party === 'company') {
          await companyOfActor(store, actor, contract.company_id, ['owner']);
          ensure(!contract.company_signed_at, 409, 'Déjà signée par l’entreprise');
          ensure(contract.institution_signed_by !== actor, 403, 'Une même personne ne signe pas pour les deux parties');
          await store.query('UPDATE unoa.b2b_contract SET company_signed_by = $2, company_signed_at = now() WHERE id = $1', [contract.id, actor]);
        } else {
          await requireRight(store, actor, contract.scope_id, 'sign');
          ensure(!contract.institution_signed_at, 409, 'Déjà signée par l’établissement');
          ensure(contract.company_signed_by !== actor, 403, 'Une même personne ne signe pas pour les deux parties');
          await store.query('UPDATE unoa.b2b_contract SET institution_signed_by = $2, institution_signed_at = now() WHERE id = $1', [contract.id, actor]);
        }
        await store.query("UPDATE unoa.b2b_contract SET state = 'active' WHERE id = $1 AND company_signed_at IS NOT NULL AND institution_signed_at IS NOT NULL", [contract.id]);
        await audit(store, actor, contract.scope_id, 'b2b.contract_signed', correlation, contract.id);
        return {};
      }
      case 'participants': {
        const contract = await contractOf(store, input.contractId);
        const company = await companyOfActor(store, actor, contract.company_id, ['owner']);
        running(contract);
        ensure(contract.kind === 'training' && contract.session_id, 422, 'Inscriptions prévues pour une formation sur mesure avec session');
        const accountId = await accountByLogin(store, input.login);
        const { rows: [count] } = await store.query<{ total: number }>('SELECT count(*)::int AS total FROM unoa.b2b_participant WHERE contract_id = $1 AND declined_at IS NULL', [contract.id]);
        ensure(contract.max_participants === null || count.total < contract.max_participants, 422, `Limite de ${contract.max_participants} collaborateurs atteinte`);
        await store.query('INSERT INTO unoa.b2b_participant(contract_id, account_id, added_by) VALUES ($1, $2, $3)', [contract.id, accountId, actor]).catch(error => {
          if (error?.code === '23505') throw new Problem(409, 'Collaborateur déjà inscrit');
          throw error;
        });
        await dispatch(store, { event: 'b2b.participant', scopeId: contract.scope_id, recipients: [accountId], correlation, values: { title: contract.title, company: company.name }, link: '/partenariats/mes' });
        return {};
      }
      case 'participant-answer': {
        const { rows: [participant] } = await store.query<{ id: string; contract_id: string; account_id: string; accepted_at: Date | null; declined_at: Date | null }>(
          'SELECT id, contract_id, account_id, accepted_at, declined_at FROM unoa.b2b_participant WHERE id = $1 FOR UPDATE', [uuid(input.participantId)]);
        ensure(participant, 404, 'Inscription introuvable');
        ensure(participant.account_id === actor, 403, 'Réponse réservée au collaborateur');
        ensure(!participant.accepted_at && !participant.declined_at, 409, 'Réponse déjà donnée');
        const contract = await contractOf(store, participant.contract_id);
        if (flag(input.accept)) {
          running(contract);
          const { rows: [existing] } = await store.query<{ id: string }>('SELECT id FROM unoa.short_enrollment WHERE session_id = $1 AND account_id = $2', [contract.session_id, actor]);
          const enrollment = existing ?? (await store.query<{ id: string }>('INSERT INTO unoa.short_enrollment(session_id, account_id, enrolled_by) VALUES ($1, $2, $2) RETURNING id', [contract.session_id, actor])).rows[0];
          await store.query('UPDATE unoa.b2b_participant SET accepted_at = now(), enrollment_id = $2 WHERE id = $1', [participant.id, enrollment.id]);
        } else await store.query('UPDATE unoa.b2b_participant SET declined_at = now() WHERE id = $1', [participant.id]);
        return {};
      }
      case 'stands': {
        const company = await companyOfActor(store, actor, String(input.companyId ?? ''), ['owner', 'recruiter']);
        const { rows: [event] } = await store.query<{ id: string; state: string }>('SELECT id, state FROM unoa.career_event WHERE id = $1', [uuid(input.eventId)]);
        ensure(event?.state === 'published', 422, 'Forum non ouvert');
        const offers = list(input.opportunities, 20).map(uuid);
        if (offers.length) {
          const { rows: [valid] } = await store.query<{ total: number }>('SELECT count(*)::int AS total FROM unoa.opportunity WHERE id = ANY($1::uuid[]) AND company_id = $2', [offers, company.id]);
          ensure(valid.total === offers.length, 422, 'Seules les offres de l’entreprise figurent sur son stand');
        }
        await store.query('INSERT INTO unoa.event_stand(event_id, company_id, pitch, meeting_url, opportunities, created_by) VALUES ($1, $2, $3, $4, $5, $6)',
          [event.id, company.id, boundedText(input.pitch, 4000, 'Présentation'), optional(input.meetingUrl, value => https(value, 'Lien de rencontre')), offers, actor]).catch(error => {
          if (error?.code === '23505') throw new Problem(409, 'Stand déjà demandé pour ce forum');
          throw error;
        });
        return {};
      }
      case 'sponsor-confirm': {
        const { rows: [deal] } = await store.query<{ id: string; company_id: string; company_confirmed_by: string | null }>('SELECT id, company_id, company_confirmed_by FROM unoa.b2b_sponsorship WHERE id = $1 FOR UPDATE', [uuid(input.sponsorshipId)]);
        ensure(deal, 404, 'Engagement introuvable');
        await companyOfActor(store, actor, deal.company_id, ['owner']);
        ensure(!deal.company_confirmed_by, 409, 'Engagement déjà confirmé');
        await store.query('UPDATE unoa.b2b_sponsorship SET company_confirmed_by = $2 WHERE id = $1', [deal.id, actor]);
        return {};
      }
      // ---- students and visitors
      case 'register-event': {
        const { rows: [event] } = await store.query<{ id: string; state: string }>('SELECT id, state FROM unoa.career_event WHERE id = $1', [uuid(input.eventId)]);
        ensure(event?.state === 'published', 422, 'Forum non ouvert');
        await store.query('INSERT INTO unoa.event_registration(event_id, account_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [event.id, actor]);
        return {};
      }
      case 'contact': {
        const { rows: [stand] } = await store.query<{ id: string; state: string; event_state: string; company_id: string }>(`SELECT stand.id, stand.state, event.state AS event_state, stand.company_id
          FROM unoa.event_stand AS stand JOIN unoa.career_event AS event ON event.id = stand.event_id WHERE stand.id = $1`, [uuid(input.standId)]);
        ensure(stand && stand.state === 'approved' && stand.event_state === 'published', 404, 'Stand introuvable');
        ensure(input.consent === 'on' || input.consent === true, 422, 'Votre accord est nécessaire pour transmettre vos coordonnées');
        await store.query('INSERT INTO unoa.stand_contact(stand_id, account_id, message, consent_statement) VALUES ($1, $2, $3, $4)',
          [stand.id, actor, boundedText(input.message, 2000, 'Message'), contactStatement]).catch(error => {
          if (error?.code === '23505') throw new Problem(409, 'Message déjà laissé sur ce stand');
          throw error;
        });
        return {};
      }
      case 'deliverables': {
        const project = await projectOf(store, input.projectId);
        ensure((await store.query('SELECT 1 FROM unoa.b2b_project_member WHERE project_id = $1 AND account_id = $2', [project.id, actor])).rows[0], 403, 'Livrable déposé par un membre du projet');
        ensure(['open', 'in_progress', 'delivered'].includes(project.state), 409, 'Projet déjà évalué');
        await store.query('INSERT INTO unoa.b2b_deliverable(project_id, title, summary, url, submitted_by) VALUES ($1, $2, $3, $4, $5)',
          [project.id, boundedText(input.title, 300, 'Intitulé'), boundedText(input.summary, 8000, 'Résumé'), optional(input.url, value => https(value, 'Lien')), actor]);
        await store.query("UPDATE unoa.b2b_project SET state = 'delivered' WHERE id = $1", [project.id]);
        return {};
      }
      case 'project-review': {
        const project = await projectOf(store, input.projectId);
        ensure(project.state === 'delivered', 409, 'Évaluation après la livraison');
        const party = project.supervisor_id === actor ? 'academic' : await memberRole(store, actor, project.company_id) === 'owner' ? 'company' : null;
        ensure(party, 403, 'Évaluation par l’encadrant académique ou le responsable de l’entreprise');
        await store.query('INSERT INTO unoa.b2b_project_review(project_id, party, reviewer_id, rating, comment) VALUES ($1, $2, $3, $4, $5)',
          [project.id, party, actor, integer(input.rating, 'Note', 1, 5), optional(input.comment, text(4000, 'Commentaire'))]).catch(error => {
          if (error?.code === '23505') throw new Problem(409, 'Évaluation déjà donnée');
          throw error;
        });
        const { rows: [count] } = await store.query<{ total: number }>('SELECT count(*)::int AS total FROM unoa.b2b_project_review WHERE project_id = $1', [project.id]);
        if (count.total === 2) await store.query("UPDATE unoa.b2b_project SET state = 'evaluated' WHERE id = $1", [project.id]);
        return {};
      }
      case 'project-start': {
        const project = await projectOf(store, input.projectId);
        ensure(project.supervisor_id === actor, 403, 'Action de l’encadrant');
        ensure(project.state === 'open', 409, 'Projet déjà commencé');
        await store.query("UPDATE unoa.b2b_project SET state = 'in_progress' WHERE id = $1", [project.id]);
        return {};
      }
      default:
        return staffAction(store, actor, action, input, correlation);
    }
  });
}

async function staffAction(store: Queryable, actor: string, action: string, input: Input, correlation: string) {
  switch (action) {
    case 'proposals': {
      const request = await requestOf(store, input.requestId);
      await requireRight(store, actor, request.scope_id, 'manage');
      ensure(['submitted', 'proposed'].includes(request.state), 409, 'Demande déjà conclue');
      const lines = linesOf(input.lines);
      const total = lines.reduce((sum, line) => sum + line.quantity * line.unit_minor, 0);
      const currency = String(input.currency ?? '').trim().toUpperCase();
      ensure(/^[A-Z]{3}$/.test(currency), 400, 'Devise : code à trois lettres');
      const program = boundedText(input.program, 20000, 'Programme');
      ensure(program.trim().length >= 20, 400, 'Programme trop court');
      const validUntil = day(input.validUntil, 'Validité');
      const maxParticipants = optional(input.maxParticipants, value => integer(value, 'Participants', 1, 10000));
      await store.query("UPDATE unoa.b2b_proposal SET state = 'superseded' WHERE request_id = $1 AND state = 'sent'", [request.id]);
      const content = JSON.stringify({ program, lines, currency, total, maxParticipants, validUntil });
      const { rows } = await store.query<{ id: string }>(`INSERT INTO unoa.b2b_proposal(request_id, version, program, lines, currency, total_minor, max_participants, valid_until, sha256, author_id)
        VALUES ($1, (SELECT coalesce(max(version), 0) + 1 FROM unoa.b2b_proposal WHERE request_id = $1), $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [request.id, program, JSON.stringify(lines), currency, total, maxParticipants, validUntil, sha(content), actor]);
      await store.query("UPDATE unoa.b2b_request SET state = 'proposed' WHERE id = $1", [request.id]);
      await dispatch(store, { event: 'b2b.proposal', scopeId: request.scope_id, recipients: await owners(store, request.company_id), correlation, values: { title: request.title }, link: '/entreprise/partenariats' });
      await audit(store, actor, request.scope_id, 'b2b.proposal_sent', correlation, rows[0].id);
      return { proposalId: rows[0].id, total };
    }
    case 'contracts': {
      const request = await requestOf(store, input.requestId);
      await requireRight(store, actor, request.scope_id, 'manage');
      ensure(request.state === 'accepted', 422, 'Convention établie sur une proposition acceptée');
      const { rows: [proposal] } = await store.query<{ id: string; total_minor: string; currency: string; max_participants: number | null; sha256: string }>(
        "SELECT id, total_minor, currency, max_participants, sha256 FROM unoa.b2b_proposal WHERE request_id = $1 AND state = 'accepted'", [request.id]);
      ensure(proposal, 422, 'Aucune proposition acceptée');
      // Divergence: the agreement carries exactly the accepted quote.
      ensure(Number(input.totalMinor) === Number(proposal.total_minor), 409, `Divergence : le montant de la convention doit être celui de la proposition acceptée (${money(proposal.total_minor, proposal.currency)})`);
      const terms = boundedText(input.terms, 40000, 'Clauses');
      ensure(terms.trim().length >= 20, 400, 'Clauses trop courtes');
      const ip = optional(input.ipClause, text(8000, 'Propriété intellectuelle')); const data = optional(input.dataAccess, text(8000, 'Accès aux données'));
      ensure(request.kind !== 'research' || (ip && data), 422, 'Une convention de recherche fixe la propriété intellectuelle et l’accès aux données');
      const startsOn = day(input.startsOn, 'Début'); const endsOn = day(input.endsOn, 'Fin');
      ensure(endsOn > startsOn, 400, 'La fin suit le début');
      const sessionId = optional(input.sessionId, uuid);
      if (request.kind === 'training') {
        ensure(sessionId, 422, 'Choisissez la session de formation');
        const { rows } = await store.query(`SELECT 1 FROM unoa.training_session AS session JOIN unoa.short_course AS course ON course.id = session.course_id
          WHERE session.id = $1 AND session.state = 'open' AND (unoa.scope_within(course.scope_id, $2) OR unoa.scope_within($2, course.scope_id))`, [sessionId, request.scope_id]);
        ensure(rows[0], 422, 'Session ouverte de l’établissement requise');
      }
      const digest = sha(JSON.stringify({ proposal: proposal.sha256, terms, ip, data, startsOn, endsOn, sessionId }));
      const { rows } = await store.query<{ id: string }>(`INSERT INTO unoa.b2b_contract(request_id, proposal_id, company_id, scope_id, kind, title, terms, ip_clause, data_access, currency, total_minor,
        max_participants, session_id, starts_on, ends_on, sha256, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
        [request.id, proposal.id, request.company_id, request.scope_id, request.kind, request.title, terms, ip, data, proposal.currency, proposal.total_minor, proposal.max_participants,
          sessionId, startsOn, endsOn, digest, actor]).catch(error => {
        if (error?.code === '23505') throw new Problem(409, 'Convention déjà établie pour cette demande');
        throw error;
      });
      await dispatch(store, { event: 'b2b.contract', scopeId: request.scope_id, recipients: await owners(store, request.company_id), correlation, values: { title: request.title }, link: '/entreprise/partenariats' });
      return { contractId: rows[0].id };
    }
    case 'invoice': {
      const contract = await contractOf(store, input.contractId);
      running(contract);
      const amount = Math.round(Number(input.amountMinor));
      ensure(Number.isFinite(amount) && amount > 0, 400, 'Montant invalide');
      const { rows: [billed] } = await store.query<{ total: string | null }>(`SELECT sum(invoice.total_minor) AS total FROM unoa.b2b_invoice AS link JOIN unoa.invoice ON invoice.id = link.invoice_id
        WHERE link.contract_id = $1`, [contract.id]);
      ensure(Number(billed.total ?? 0) + amount <= Number(contract.total_minor), 422, `Divergence : la facturation dépasserait le montant de la convention (${money(contract.total_minor, contract.currency)})`);
      const [payer] = await owners(store, contract.company_id);
      ensure(payer, 422, 'L’entreprise n’a plus de responsable');
      const invoice = await issueLinesInvoice(store, actor, contract.scope_id, payer, contract.currency,
        [{ label: boundedText(input.label, 200, 'Libellé'), quantity: 1, unit_minor: amount }], day(input.dueOn, 'Échéance'), correlation);
      await store.query('INSERT INTO unoa.b2b_invoice(invoice_id, contract_id) VALUES ($1, $2)', [invoice.id, contract.id]);
      return { invoiceId: invoice.id, number: invoice.number };
    }
    case 'funding': {
      const contract = await contractOf(store, input.contractId);
      await requireRight(store, actor, contract.scope_id, 'manage');
      ensure(contract.state === 'active', 409, 'Convention non active');
      const state = choice(input.funding, ['ok', 'interrupted'] as const, 'Financement');
      const note = optional(input.note, text(2000, 'Motif'));
      ensure(state === 'ok' || note, 400, 'Motivez l’interruption');
      await store.query('UPDATE unoa.b2b_contract SET funding = $2, funding_note = $3 WHERE id = $1', [contract.id, state, note]);
      await audit(store, actor, contract.scope_id, 'b2b.funding_' + state, correlation, contract.id);
      return {};
    }
    case 'contract-close': {
      const contract = await contractOf(store, input.contractId);
      await requireRight(store, actor, contract.scope_id, 'sign');
      ensure(contract.state === 'active', 409, 'Convention non active');
      await store.query('UPDATE unoa.b2b_contract SET state = $2 WHERE id = $1', [contract.id, choice(input.state, ['completed', 'terminated'] as const, 'Clôture')]);
      return {};
    }
    case 'projects': {
      const contract = await contractOf(store, input.contractId);
      await requireRight(store, actor, contract.scope_id, 'manage');
      running(contract);
      ensure(['innovation', 'research'].includes(contract.kind), 422, 'Projets rattachés à une mission d’innovation ou de recherche');
      const supervisor = uuid(input.supervisorId);
      ensure((await store.query('SELECT 1 FROM unoa.scope_people($1, NULL) WHERE id = $2', [contract.scope_id, supervisor])).rows[0], 422, 'L’encadrant appartient à l’établissement');
      const { rows } = await store.query<{ id: string }>('INSERT INTO unoa.b2b_project(contract_id, title, brief, confidential, supervisor_id, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [contract.id, boundedText(input.title, 300, 'Intitulé'), boundedText(input.brief, 8000, 'Cahier des charges'), flag(input.confidential), supervisor, actor]);
      return { projectId: rows[0].id };
    }
    case 'project-members': {
      const project = await projectOf(store, input.projectId);
      ensure(project.supervisor_id === actor || (await rights(store, actor, project.scope_id))?.manage, 403, 'Équipe composée par l’encadrant ou les responsables');
      const accountId = await accountByLogin(store, input.login);
      await store.query('INSERT INTO unoa.b2b_project_member(project_id, account_id, added_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [project.id, accountId, actor]);
      return {};
    }
    case 'sponsorships': {
      const scopeId = uuid(input.scopeId);
      await requireRight(store, actor, scopeId, 'manage');
      const { rows: [company] } = await store.query<{ id: string; state: string }>('SELECT id, state FROM unoa.company WHERE id = $1 AND unoa.scope_within(scope_id, $2)', [uuid(input.companyId), scopeId]);
      ensure(company?.state === 'approved', 422, 'Entreprise partenaire approuvée de l’établissement requise');
      const currency = String(input.currency ?? '').trim().toUpperCase();
      ensure(/^[A-Z]{3}$/.test(currency), 400, 'Devise : code à trois lettres');
      const amount = Math.round(Number(input.amountMinor));
      ensure(Number.isFinite(amount) && amount > 0, 400, 'Montant invalide');
      const { rows } = await store.query<{ id: string }>('INSERT INTO unoa.b2b_sponsorship(company_id, scope_id, kind, title, criteria, currency, amount_minor, recorded_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
        [company.id, scopeId, choice(input.kind, ['patronage', 'sponsorship', 'scholarship'] as const, 'Nature'), boundedText(input.title, 300, 'Intitulé'),
          optional(input.criteria, text(4000, 'Critères')), currency, amount, actor]);
      return { sponsorshipId: rows[0].id };
    }
    case 'sponsorship-state': {
      const { rows: [deal] } = await store.query<{ id: string; scope_id: string; title: string; state: string }>('SELECT id, scope_id, title, state FROM unoa.b2b_sponsorship WHERE id = $1 FOR UPDATE', [uuid(input.sponsorshipId)]);
      ensure(deal, 404, 'Engagement introuvable');
      await requireRight(store, actor, deal.scope_id, 'manage');
      const state = choice(input.state, ['active', 'interrupted', 'completed'] as const, 'État');
      const note = optional(input.note, text(2000, 'Motif'));
      ensure(state !== 'interrupted' || note, 400, 'Motivez l’interruption');
      ensure(deal.state !== 'completed' && deal.state !== state, 409, 'Changement impossible');
      await store.query('UPDATE unoa.b2b_sponsorship SET state = $2, state_note = $3 WHERE id = $1', [deal.id, state, note]);
      if (state === 'interrupted') {
        const { rows } = await store.query<{ account_id: string }>('SELECT DISTINCT account_id FROM unoa.b2b_award WHERE sponsorship_id = $1', [deal.id]);
        await dispatch(store, { event: 'b2b.award', scopeId: deal.scope_id, recipients: rows.map(row => row.account_id), correlation, values: { title: deal.title, status: 'financement interrompu' }, link: '/partenariats/mes' });
      }
      return {};
    }
    case 'awards': {
      const { rows: [deal] } = await store.query<{ id: string; scope_id: string; title: string; state: string; amount_minor: string; currency: string; company_confirmed_by: string | null }>(
        'SELECT id, scope_id, title, state, amount_minor, currency, company_confirmed_by FROM unoa.b2b_sponsorship WHERE id = $1 FOR UPDATE', [uuid(input.sponsorshipId)]);
      ensure(deal, 404, 'Engagement introuvable');
      await requireRight(store, actor, deal.scope_id, 'manage');
      ensure(deal.state === 'active', 422, 'Financement interrompu ou terminé : aucune nouvelle attribution');
      ensure(deal.company_confirmed_by, 422, 'Engagement non encore confirmé par l’entreprise');
      const amount = Math.round(Number(input.amountMinor));
      ensure(Number.isFinite(amount) && amount > 0, 400, 'Montant invalide');
      const { rows: [used] } = await store.query<{ total: string | null }>('SELECT sum(amount_minor) AS total FROM unoa.b2b_award WHERE sponsorship_id = $1', [deal.id]);
      ensure(Number(used.total ?? 0) + amount <= Number(deal.amount_minor), 422, `Montant engagé dépassé (${money(deal.amount_minor, deal.currency)})`);
      const accountId = await accountByLogin(store, input.login);
      ensure(accountId !== actor, 403, 'Une personne ne s’attribue pas une bourse');
      await store.query('INSERT INTO unoa.b2b_award(sponsorship_id, account_id, amount_minor, reason, decided_by) VALUES ($1, $2, $3, $4, $5)',
        [deal.id, accountId, amount, boundedText(input.reason, 2000, 'Motif'), actor]);
      await dispatch(store, { event: 'b2b.award', scopeId: deal.scope_id, recipients: [accountId], correlation, values: { title: deal.title, status: 'attribution de ' + money(amount, deal.currency) }, link: '/partenariats/mes' });
      await audit(store, actor, deal.scope_id, 'b2b.award', correlation, deal.id);
      return {};
    }
    case 'events': {
      const scopeId = uuid(input.scopeId);
      await requireRight(store, actor, scopeId, 'manage');
      const startsAt = utcTime(input.startsAt); const endsAt = utcTime(input.endsAt);
      ensure(new Date(endsAt) > new Date(startsAt), 400, 'La fin suit le début');
      const { rows } = await store.query<{ id: string }>('INSERT INTO unoa.career_event(scope_id, title, description, starts_at, ends_at, online, place, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
        [scopeId, boundedText(input.title, 300, 'Intitulé'), boundedText(input.description, 8000, 'Description'), startsAt, endsAt, flag(input.online ?? true), optional(input.place, text(500, 'Lieu')), actor]);
      return { eventId: rows[0].id };
    }
    case 'event-state': {
      const { rows: [event] } = await store.query<{ id: string; scope_id: string; state: string }>('SELECT id, scope_id, state FROM unoa.career_event WHERE id = $1 FOR UPDATE', [uuid(input.eventId)]);
      ensure(event, 404, 'Forum introuvable');
      await requireRight(store, actor, event.scope_id, 'manage');
      const state = choice(input.state, ['published', 'closed'] as const, 'État');
      ensure(state === 'published' ? event.state === 'draft' : event.state === 'published', 409, 'Changement impossible');
      await store.query('UPDATE unoa.career_event SET state = $2 WHERE id = $1', [event.id, state]);
      return {};
    }
    case 'stand-decision': {
      const { rows: [stand] } = await store.query<{ id: string; scope_id: string; state: string; created_by: string }>(`SELECT stand.id, event.scope_id, stand.state, stand.created_by FROM unoa.event_stand AS stand
        JOIN unoa.career_event AS event ON event.id = stand.event_id WHERE stand.id = $1 FOR UPDATE OF stand`, [uuid(input.standId)]);
      ensure(stand, 404, 'Stand introuvable');
      await requireRight(store, actor, stand.scope_id, 'manage');
      ensure(stand.created_by !== actor, 403, 'L’auteur du stand ne le valide pas');
      ensure(stand.state === 'pending', 409, 'Stand déjà traité');
      await store.query('UPDATE unoa.event_stand SET state = $2, decided_by = $3 WHERE id = $1', [stand.id, choice(input.decision, ['approved', 'refused'] as const, 'Décision'), actor]);
      return {};
    }
    default:
      throw new Problem(404, 'Opération inconnue');
  }
}

// --------------------------------------------------------------- read models

async function invoicesOf(store: Queryable, contractId: string) {
  const { rows } = await store.query<{ id: string; number: string; total_minor: string; currency: string; due: string | null }>(`SELECT invoice.id, invoice.number, invoice.total_minor, invoice.currency,
    (SELECT sum(amount_minor) FROM unoa.ledger_entry WHERE invoice_id = invoice.id)::text AS due FROM unoa.b2b_invoice AS link JOIN unoa.invoice ON invoice.id = link.invoice_id
    WHERE link.contract_id = $1 ORDER BY invoice.issued_at`, [contractId]);
  return rows.map(row => ({ ...row, paid: Number(row.due ?? 0) <= 0 }));
}

// Sponsored employees' follow-up: only after the employee accepted, and only progress (B2B-004).
async function participantsOf(store: Queryable, contractId: string, forCompany: boolean) {
  const { rows } = await store.query<{ id: string; name: string | null; accepted_at: Date | null; declined_at: Date | null; state: string | null; modules: number }>(`
    SELECT participant.id, account.display_name AS name, participant.accepted_at, participant.declined_at, enrollment.state,
      (SELECT count(*)::int FROM unoa.module_result WHERE enrollment_id = enrollment.id) AS modules
    FROM unoa.b2b_participant AS participant JOIN unoa.account ON account.id = participant.account_id
    LEFT JOIN unoa.short_enrollment AS enrollment ON enrollment.id = participant.enrollment_id
    WHERE participant.contract_id = $1 ORDER BY participant.added_at`, [contractId]);
  return rows.map(row => forCompany && !row.accepted_at ? { ...row, state: null, modules: 0 } : row);
}

export async function companyPartnerships(settings: IamSettings, actor: string) {
  const store = database(settings);
  const { rows: companies } = await store.query<{ id: string; name: string; state: string; role: string }>(`SELECT company.id, company.name, company.state, member.role FROM unoa.company
    JOIN unoa.company_member AS member ON member.company_id = company.id AND member.account_id = $1 AND member.role IN ('owner', 'recruiter') AND member.removed_at IS NULL ORDER BY company.name`, [actor]);
  const result = [];
  for (const company of companies) {
    const [requests, contracts, projects, sponsorships, stands, events] = await Promise.all([
      store.query<{ id: string; kind: string; title: string; state: string; created_at: Date; proposals: { id: string; version: number; program: string; lines: { label: string; quantity: number; unit_minor: number }[];
        currency: string; total_minor: string; valid_until: string; state: string }[] }>(`SELECT request.id, request.kind, request.title, request.state, request.created_at,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', proposal.id, 'version', proposal.version, 'program', proposal.program, 'lines', proposal.lines, 'currency', proposal.currency,
          'total_minor', proposal.total_minor, 'valid_until', proposal.valid_until, 'state', proposal.state) ORDER BY proposal.version DESC) FROM unoa.b2b_proposal AS proposal WHERE proposal.request_id = request.id), '[]') AS proposals
        FROM unoa.b2b_request AS request WHERE request.company_id = $1 ORDER BY request.created_at DESC`, [company.id]),
      store.query<ContractRow & { terms: string; ip_clause: string | null; data_access: string | null; starts_on: string; ends_on: string; funding_note: string | null }>(
        'SELECT *, starts_on::text, ends_on::text FROM unoa.b2b_contract WHERE company_id = $1 ORDER BY created_at DESC', [company.id]),
      store.query<{ id: string; title: string; state: string; contract: string; deliverables: number }>(`SELECT project.id, project.title, project.state, contract.title AS contract,
        (SELECT count(*)::int FROM unoa.b2b_deliverable WHERE project_id = project.id) AS deliverables FROM unoa.b2b_project AS project
        JOIN unoa.b2b_contract AS contract ON contract.id = project.contract_id WHERE contract.company_id = $1 ORDER BY project.created_at DESC`, [company.id]),
      store.query<{ id: string; kind: string; title: string; amount_minor: string; currency: string; state: string; state_note: string | null; confirmed: boolean; awarded: string | null }>(`
        SELECT deal.id, deal.kind, deal.title, deal.amount_minor, deal.currency, deal.state, deal.state_note, deal.company_confirmed_by IS NOT NULL AS confirmed,
          (SELECT sum(amount_minor) FROM unoa.b2b_award WHERE sponsorship_id = deal.id)::text AS awarded FROM unoa.b2b_sponsorship AS deal WHERE deal.company_id = $1 ORDER BY deal.created_at DESC`, [company.id]),
      store.query<{ id: string; event: string; state: string; contacts: { name: string | null; message: string; at: string }[] }>(`SELECT stand.id, event.title AS event, stand.state,
        coalesce((SELECT jsonb_agg(jsonb_build_object('name', account.display_name, 'message', contact.message, 'at', contact.created_at) ORDER BY contact.created_at)
          FROM unoa.stand_contact AS contact JOIN unoa.account ON account.id = contact.account_id WHERE contact.stand_id = stand.id), '[]') AS contacts
        FROM unoa.event_stand AS stand JOIN unoa.career_event AS event ON event.id = stand.event_id WHERE stand.company_id = $1 ORDER BY event.starts_at DESC`, [company.id]),
      store.query<{ id: string; title: string; starts_at: Date }>(`SELECT id, title, starts_at FROM unoa.career_event WHERE state = 'published' AND ends_at > now()
        AND NOT EXISTS (SELECT 1 FROM unoa.event_stand WHERE event_id = career_event.id AND company_id = $1) ORDER BY starts_at`, [company.id]),
    ]);
    const detailed = [];
    for (const contract of contracts.rows) detailed.push({ ...contract, invoices: await invoicesOf(store, contract.id), participants: await participantsOf(store, contract.id, true) });
    const { rows: offers } = await store.query<{ id: string; title: string }>("SELECT id, title FROM unoa.opportunity WHERE company_id = $1 AND state = 'published' ORDER BY title", [company.id]);
    result.push({ ...company, requests: requests.rows, contracts: detailed, projects: projects.rows, sponsorships: sponsorships.rows, stands: stands.rows, events: events.rows, offers });
  }
  return { companies: result };
}

export async function b2bContexts(settings: IamSettings, actor: string) {
  const { rows } = await database(settings).query<{ id: string; label: string }>(`SELECT scope.id, scope.label FROM unoa.scope JOIN unoa.scope_type AS kind ON kind.code = scope.type_code
    WHERE kind.nature IN ('institution', 'centre') AND unoa.has_scope_permission($1, 'b2b.read', scope.id) ORDER BY scope.label LIMIT 200`, [actor]);
  return rows;
}

export async function b2bOverview(settings: IamSettings, actor: string, scope: string) {
  const scopeId = uuid(scope);
  const store = database(settings);
  const granted = await requireRight(store, actor, scopeId, 'read');
  const { rows: [fin] } = await store.query<{ invoice: boolean }>("SELECT unoa.has_scope_permission($1, 'fin.invoice', $2) AS invoice", [actor, scopeId]);
  const [label, requests, contracts, projects, sponsorships, events, companies, sessions, people] = await Promise.all([
    store.query<{ label: string; currency: string | null }>('SELECT label, unoa.scope_currency($1) AS currency FROM unoa.scope WHERE id = $1', [scopeId]),
    store.query<{ id: string; company: string; kind: string; title: string; need: string; participants: number | null; confidential: boolean; state: string; proposals: number }>(`
      SELECT request.id, company.name AS company, request.kind, request.title, request.need, request.participants, request.confidential, request.state,
        (SELECT count(*)::int FROM unoa.b2b_proposal WHERE request_id = request.id) AS proposals FROM unoa.b2b_request AS request JOIN unoa.company ON company.id = request.company_id
      WHERE unoa.scope_within(request.scope_id, $1) ORDER BY request.state = 'submitted' DESC, request.created_at DESC LIMIT 300`, [scopeId]),
    store.query<ContractRow & { company: string; starts_on: string; ends_on: string; funding_note: string | null; accepted_total: string }>(`SELECT contract.*, company.name AS company,
      contract.starts_on::text, contract.ends_on::text, contract.total_minor::text AS accepted_total FROM unoa.b2b_contract AS contract JOIN unoa.company ON company.id = contract.company_id
      WHERE unoa.scope_within(contract.scope_id, $1) ORDER BY contract.created_at DESC LIMIT 300`, [scopeId]),
    store.query<{ id: string; title: string; state: string; contract: string; confidential: boolean; supervisor: string | null; rating: string | null }>(`SELECT project.id, project.title, project.state,
      contract.title AS contract, project.confidential, account.display_name AS supervisor, (SELECT round(avg(rating), 1)::text FROM unoa.b2b_project_review WHERE project_id = project.id) AS rating
      FROM unoa.b2b_project AS project JOIN unoa.b2b_contract AS contract ON contract.id = project.contract_id JOIN unoa.account ON account.id = project.supervisor_id
      WHERE unoa.scope_within(contract.scope_id, $1) ORDER BY project.created_at DESC LIMIT 300`, [scopeId]),
    store.query<{ id: string; company: string; kind: string; title: string; amount_minor: string; currency: string; state: string; confirmed: boolean; awarded: string | null }>(`
      SELECT deal.id, company.name AS company, deal.kind, deal.title, deal.amount_minor, deal.currency, deal.state, deal.company_confirmed_by IS NOT NULL AS confirmed,
        (SELECT sum(amount_minor) FROM unoa.b2b_award WHERE sponsorship_id = deal.id)::text AS awarded
      FROM unoa.b2b_sponsorship AS deal JOIN unoa.company ON company.id = deal.company_id WHERE unoa.scope_within(deal.scope_id, $1) ORDER BY deal.created_at DESC LIMIT 300`, [scopeId]),
    store.query<{ id: string; title: string; state: string; starts_at: Date; registrations: number; stands: { id: string; company: string; state: string; own: boolean; contacts: number }[] }>(`
      SELECT event.id, event.title, event.state, event.starts_at, (SELECT count(*)::int FROM unoa.event_registration WHERE event_id = event.id) AS registrations,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', stand.id, 'company', company.name, 'state', stand.state, 'own', stand.created_by = $2,
          'contacts', (SELECT count(*) FROM unoa.stand_contact WHERE stand_id = stand.id))) FROM unoa.event_stand AS stand JOIN unoa.company ON company.id = stand.company_id
          WHERE stand.event_id = event.id), '[]') AS stands
      FROM unoa.career_event AS event WHERE unoa.scope_within(event.scope_id, $1) ORDER BY event.starts_at DESC LIMIT 100`, [scopeId, actor]),
    store.query<{ id: string; name: string }>("SELECT id, name FROM unoa.company WHERE state = 'approved' AND unoa.scope_within(scope_id, $1) ORDER BY name", [scopeId]),
    store.query<{ id: string; label: string }>(`SELECT session.id, course.title || ' — ' || session.label AS label FROM unoa.training_session AS session JOIN unoa.short_course AS course ON course.id = session.course_id
      WHERE session.state = 'open' AND (unoa.scope_within(course.scope_id, $1) OR unoa.scope_within($1, course.scope_id)) ORDER BY session.starts_on LIMIT 200`, [scopeId]),
    store.query<{ id: string; name: string | null }>('SELECT id, name FROM unoa.scope_people($1, NULL) ORDER BY name LIMIT 300', [scopeId]),
  ]);
  ensure(label.rows[0], 404, 'Établissement introuvable');
  const detailed = [];
  for (const contract of contracts.rows) detailed.push({ ...contract, invoices: await invoicesOf(store, contract.id), participants: await participantsOf(store, contract.id, false) });
  return { scope: { id: scopeId, label: label.rows[0].label, currency: label.rows[0].currency }, rights: { ...granted, invoice: !!fin?.invoice }, requests: requests.rows, contracts: detailed, projects: projects.rows,
    sponsorships: sponsorships.rows, events: events.rows, companies: companies.rows, sessions: sessions.rows, people: people.rows, impact: impactOf(detailed, projects.rows, sponsorships.rows, events.rows) };
}

// B2B-010: indicators computed from the records themselves.
function impactOf(contracts: { kind: string; state: string; total_minor: string; currency: string; invoices: { total_minor: string; paid: boolean }[]; participants: { accepted_at: Date | null; state: string | null }[] }[],
  projects: { state: string; rating: string | null }[], sponsorships: { amount_minor: string; awarded: string | null; currency: string }[], events: { registrations: number; stands: { contacts: number; state: string }[] }[]) {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const rated = projects.filter(item => item.rating !== null);
  return {
    contracts: contracts.length, active: contracts.filter(item => item.state === 'active').length,
    byKind: Object.fromEntries(Object.keys(requestKinds).map(kind => [kind, contracts.filter(item => item.kind === kind).length])),
    contracted: sum(contracts.map(item => Number(item.total_minor))), invoiced: sum(contracts.flatMap(item => item.invoices.map(invoice => Number(invoice.total_minor)))),
    paid: sum(contracts.flatMap(item => item.invoices.filter(invoice => invoice.paid).map(invoice => Number(invoice.total_minor)))),
    currency: contracts[0]?.currency ?? sponsorships[0]?.currency ?? null,
    participants: sum(contracts.map(item => item.participants.filter(row => row.accepted_at).length)),
    completed: sum(contracts.map(item => item.participants.filter(row => row.state === 'completed').length)),
    projects: projects.length, delivered: projects.filter(item => ['delivered', 'evaluated'].includes(item.state)).length,
    rating: rated.length ? Math.round(sum(rated.map(item => Number(item.rating))) / rated.length * 10) / 10 : null,
    pledged: sum(sponsorships.map(item => Number(item.amount_minor))), awarded: sum(sponsorships.map(item => Number(item.awarded ?? 0))),
    registrations: sum(events.map(item => item.registrations)), contacts: sum(events.flatMap(item => item.stands.map(stand => Number(stand.contacts)))),
  };
}

export async function projectDetail(settings: IamSettings, actor: string, id: string) {
  const store = database(settings);
  const project = await projectOf(store, id);
  ensure(await canReadProject(store, actor, project), 403, 'Projet confidentiel : réservé à ses membres, à l’entreprise et aux responsables');
  const [brief, members, deliverables, reviews] = await Promise.all([
    store.query<{ brief: string }>('SELECT brief FROM unoa.b2b_project WHERE id = $1', [project.id]),
    store.query<{ name: string | null }>('SELECT account.display_name AS name FROM unoa.b2b_project_member AS member JOIN unoa.account ON account.id = member.account_id WHERE member.project_id = $1', [project.id]),
    store.query<{ title: string; summary: string; url: string | null; author: string | null; created_at: Date }>(`SELECT deliverable.title, deliverable.summary, deliverable.url, account.display_name AS author, deliverable.created_at
      FROM unoa.b2b_deliverable AS deliverable JOIN unoa.account ON account.id = deliverable.submitted_by WHERE deliverable.project_id = $1 ORDER BY deliverable.created_at`, [project.id]),
    store.query<{ party: string; rating: number; comment: string | null }>('SELECT party, rating, comment FROM unoa.b2b_project_review WHERE project_id = $1', [project.id]),
  ]);
  const member = !!(await store.query('SELECT 1 FROM unoa.b2b_project_member WHERE project_id = $1 AND account_id = $2', [project.id, actor])).rows[0];
  const owner = await memberRole(store, actor, project.company_id) === 'owner';
  return { project, brief: brief.rows[0].brief, members: members.rows, deliverables: deliverables.rows, reviews: reviews.rows, member, supervisor: project.supervisor_id === actor, owner };
}

export async function myPartnerships(settings: IamSettings, actor: string) {
  const store = database(settings);
  const [participations, projects, awards, events] = await Promise.all([
    store.query<{ id: string; title: string; company: string; accepted_at: Date | null; declined_at: Date | null; session: string | null }>(`SELECT participant.id, contract.title, company.name AS company,
      participant.accepted_at, participant.declined_at, (SELECT course.title || ' — ' || session.label FROM unoa.training_session AS session JOIN unoa.short_course AS course ON course.id = session.course_id
        WHERE session.id = contract.session_id) AS session
      FROM unoa.b2b_participant AS participant JOIN unoa.b2b_contract AS contract ON contract.id = participant.contract_id JOIN unoa.company ON company.id = contract.company_id
      WHERE participant.account_id = $1 ORDER BY participant.added_at DESC`, [actor]),
    store.query<{ id: string; title: string; state: string; company: string; role: string }>(`SELECT project.id, project.title, project.state, company.name AS company,
      CASE WHEN project.supervisor_id = $1 THEN 'Encadrant' ELSE 'Membre' END AS role FROM unoa.b2b_project AS project JOIN unoa.b2b_contract AS contract ON contract.id = project.contract_id
      JOIN unoa.company ON company.id = contract.company_id WHERE project.supervisor_id = $1 OR EXISTS (SELECT 1 FROM unoa.b2b_project_member WHERE project_id = project.id AND account_id = $1)
      ORDER BY project.created_at DESC`, [actor]),
    store.query<{ title: string; company: string; amount_minor: string; currency: string; state: string; created_at: Date }>(`SELECT deal.title, company.name AS company, award.amount_minor, deal.currency,
      deal.state, award.created_at FROM unoa.b2b_award AS award JOIN unoa.b2b_sponsorship AS deal ON deal.id = award.sponsorship_id JOIN unoa.company ON company.id = deal.company_id
      WHERE award.account_id = $1 ORDER BY award.created_at DESC`, [actor]),
    store.query<{ id: string; title: string; starts_at: Date }>('SELECT event.id, event.title, event.starts_at FROM unoa.event_registration AS registration JOIN unoa.career_event AS event ON event.id = registration.event_id WHERE registration.account_id = $1 ORDER BY event.starts_at', [actor]),
  ]);
  return { participations: participations.rows, projects: projects.rows, awards: awards.rows, events: events.rows };
}

export async function publicEvents(settings: IamSettings, actor: string | null) {
  const { rows } = await database(settings).query<{ id: string; title: string; description: string; starts_at: Date; ends_at: Date; online: boolean; place: string | null; registered: boolean;
    stands: { id: string; company: string; pitch: string; meeting_url: string | null; offers: { id: string; title: string }[]; contacted: boolean }[] }>(`
    SELECT event.id, event.title, event.description, event.starts_at, event.ends_at, event.online, event.place,
      EXISTS (SELECT 1 FROM unoa.event_registration WHERE event_id = event.id AND account_id = $1) AS registered,
      coalesce((SELECT jsonb_agg(jsonb_build_object('id', stand.id, 'company', company.name, 'pitch', stand.pitch, 'meeting_url', stand.meeting_url,
        'offers', coalesce((SELECT jsonb_agg(jsonb_build_object('id', offer.id, 'title', offer.title)) FROM unoa.opportunity AS offer WHERE offer.id = ANY(stand.opportunities) AND offer.state = 'published'), '[]'),
        'contacted', EXISTS (SELECT 1 FROM unoa.stand_contact WHERE stand_id = stand.id AND account_id = $1)) ORDER BY company.name)
        FROM unoa.event_stand AS stand JOIN unoa.company ON company.id = stand.company_id WHERE stand.event_id = event.id AND stand.state = 'approved' AND company.state = 'approved'), '[]') AS stands
    FROM unoa.career_event AS event WHERE event.state = 'published' AND event.ends_at > now() ORDER BY event.starts_at LIMIT 50`, [actor]);
  return rows;
}
