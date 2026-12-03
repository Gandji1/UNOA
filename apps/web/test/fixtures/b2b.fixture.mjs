import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Services to companies (lot 029): request from an approved company, versioned
// proposal and quote accepted by the company's owner, agreement on the accepted
// proposal (divergence refused), two signatures, invoices tied to the agreement
// within its amount, sponsored employees within the limit with their consent
// before any follow-up, confidential innovation project, deliverables and
// reviews, research agreement clauses, patronage and scholarships within the
// pledge, interrupted funding, career fair with validated stands and contacts
// with consent, impact indicators.
export async function exerciseB2b({ database, issuer, login, call, origin }) {
  const { rows: [univ] } = await database.query("SELECT id FROM unoa.scope WHERE label = 'Université Alpha'");
  const names = ['manager', 'signer', 'accountant', 'supervisor', 'owner', 'recruiter', 'pending', 'employee1', 'employee2', 'employee3', 'student', 'outsider'];
  const ids = Object.fromEntries(names.map(name => [name, randomUUID()]));
  await database.query(`INSERT INTO unoa.access_role(code) VALUES ('b2b_manager_t'), ('b2b_signer_t'), ('b2b_accountant_t'), ('b2b_staff_t');
    INSERT INTO unoa.role_permission VALUES ('b2b_manager_t', 'b2b.read'), ('b2b_manager_t', 'b2b.manage'), ('b2b_signer_t', 'b2b.read'), ('b2b_signer_t', 'b2b.sign'),
      ('b2b_accountant_t', 'b2b.read'), ('b2b_accountant_t', 'fin.read'), ('b2b_accountant_t', 'fin.invoice'), ('b2b_staff_t', 'lms.read');`);
  const roles = { manager: 'b2b_manager_t', signer: 'b2b_signer_t', accountant: 'b2b_accountant_t', supervisor: 'b2b_staff_t' };
  for (const [name, id] of Object.entries(ids)) {
    await database.query('INSERT INTO unoa.account (id, display_name) VALUES ($1, $2)', [id, 'B2B ' + name]);
    await database.query('INSERT INTO unoa.login_identity VALUES ($1, $2, $3)', [issuer.origin, 'b2b-' + name, id]);
    await database.query("INSERT INTO unoa.local_credential(account_id, login, password_hash, must_change) VALUES ($1, $2, 'scrypt$16384$8$1$c2FsdA$aGFzaA', false)", [id, 'b2b.' + name]);
    if (roles[name]) await database.query('INSERT INTO unoa.role_grant(account_id, scope_id, role_code, effective_from, include_descendants) VALUES ($1, $2, $3, now(), true)', [id, univ.id, roles[name]]);
  }
  // Test-only: an approved company, a pending one, a published short course with an open session.
  const company = randomUUID(); const pending = randomUUID(); const course = randomUUID(); const session = randomUUID();
  await database.query(`BEGIN; SET LOCAL session_replication_role = replica;
    INSERT INTO unoa.company(id, scope_id, name, registration_number, country, representative_name, representative_title, state, created_by)
      VALUES ('${company}', '${univ.id}', 'Industrie Partenaire (test)', 'RB-IP-0001', 'Bénin', 'Directrice', 'Directrice', 'approved', '${ids.owner}'),
             ('${pending}', '${univ.id}', 'En attente (test)', 'RB-EA-0002', 'Bénin', 'Gérant', 'Gérant', 'pending', '${ids.pending}');
    INSERT INTO unoa.company_member(company_id, account_id, role, added_by) VALUES ('${company}', '${ids.owner}', 'owner', '${ids.owner}'),
      ('${company}', '${ids.recruiter}', 'recruiter', '${ids.owner}'), ('${pending}', '${ids.pending}', 'owner', '${ids.pending}');
    INSERT INTO unoa.short_course(id, scope_id, code, title, description, duration_hours, pass_threshold, state, author_id, publisher_id)
      VALUES ('${course}', '${univ.id}', 'B2B-DATA', 'Données pour managers (test)', 'Formation courte de recette.', 14, 50, 'published', '${ids.manager}', '${ids.signer}');
    INSERT INTO unoa.training_session(id, course_id, label, modality, starts_on, ends_on, created_by) VALUES ('${session}', '${course}', 'Session entreprise (test)', 'online', current_date, current_date + 30, '${ids.manager}');
    COMMIT;`);
  const cookies = {};
  for (const name of names) {
    issuer.useIdentity('b2b-' + name, 'test-mfa');
    cookies[name] = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const post = (action, who, data) => call('/api/v1/b2b/' + action, { method: 'POST', headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const get = (path, who) => call(path, { headers: who ? { Cookie: cookies[who] } : {} });
  async function okay(response) {
    const result = await response;
    assert.equal(result.status, 200, result.ok ? '' : JSON.stringify(await result.clone().json()));
    return result.json();
  }
  const status = async (response, expected, label) => {
    const result = await response;
    assert.equal(result.status, expected, label + (result.status === expected ? '' : ' — ' + (await result.text()).slice(0, 300)));
  };
  const at = days => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const overview = () => okay(get(`/api/v1/b2b/scopes?scopeId=${univ.id}`, 'manager'));
  const companySide = async () => (await okay(get('/api/v1/b2b/company', 'owner'))).companies[0];

  // 1. Training request → proposal versions → acceptance by the owner.
  const need = 'Former vingt cadres à la lecture des données de production.';
  await status(post('requests', 'pending', { companyId: pending, kind: 'training', title: 'X', need }), 422, 'entreprise non approuvée');
  await status(post('requests', 'outsider', { companyId: company, kind: 'training', title: 'X', need }), 403, 'hors entreprise');
  const training = (await okay(post('requests', 'recruiter', { companyId: company, kind: 'training', title: 'Formation données (test)', need, participants: 2 }))).requestId;
  const proposal = data => post('proposals', 'manager', { requestId: training, program: 'Deux jours : indicateurs, tableaux de bord, cas pratiques.', currency: 'XOF', validUntil: at(30), maxParticipants: 2, ...data });
  await status(proposal({ lines: 'Sans format' }), 400, 'ligne de devis');
  await status(post('proposals', 'recruiter', { requestId: training, program: 'x'.repeat(30), currency: 'XOF', validUntil: at(30), lines: 'A ; 1 ; 10' }), 403, 'proposition par l’établissement');
  await okay(proposal({ lines: 'Formation ; 2 ; 150000' }));
  const second = await okay(proposal({ lines: 'Formation ; 2 ; 125000\nSupports ; 1 ; 50000' }));
  assert.equal(second.total, 300000);
  let side = await companySide();
  const proposals = side.requests.find(item => item.id === training).proposals;
  assert.deepEqual(proposals.map(item => item.state), ['sent', 'superseded'], 'version précédente remplacée');
  await status(post('accept-proposal', 'recruiter', { proposalId: proposals[1].id }), 403, 'acceptation par le responsable');
  await status(post('accept-proposal', 'owner', { proposalId: proposals[1].id }), 409, 'version remplacée');
  await okay(post('accept-proposal', 'owner', { proposalId: proposals[0].id }));

  // 2. Agreement on the accepted proposal; divergence refused; two signatures.
  const terms = 'Objet, calendrier, obligations des parties, paiement à trente jours, confidentialité.';
  await status(post('contracts', 'manager', { requestId: training, terms, totalMinor: 250000, startsOn: at(0), endsOn: at(60), sessionId: session }), 409, 'divergence de montant');
  await status(post('contracts', 'manager', { requestId: training, terms, totalMinor: 300000, startsOn: at(0), endsOn: at(60) }), 422, 'session requise');
  const contract = (await okay(post('contracts', 'manager', { requestId: training, terms, totalMinor: 300000, startsOn: at(0), endsOn: at(60), sessionId: session }))).contractId;
  side = await companySide();
  const digest = side.contracts.find(item => item.id === contract).sha256;
  await status(post('contract-sign', 'owner', { contractId: contract, party: 'company', sha256: 'f'.repeat(64) }), 409, 'empreinte différente');
  await status(post('contract-sign', 'manager', { contractId: contract, party: 'institution', sha256: digest }), 403, 'signature habilitée');
  await okay(post('contract-sign', 'owner', { contractId: contract, party: 'company', sha256: digest }));
  await okay(post('contract-sign', 'signer', { contractId: contract, party: 'institution', sha256: digest }));

  // 3. Invoices within the agreement.
  await status(post('invoice', 'manager', { contractId: contract, amountMinor: 100000, label: 'Acompte', dueOn: at(30) }), 403, 'facturation par les finances');
  const invoice = await okay(post('invoice', 'accountant', { contractId: contract, amountMinor: 200000, label: 'Acompte formation', dueOn: at(30) }));
  assert.match(invoice.number, /^FAC-\d{4}-\d{6}$/);
  await status(post('invoice', 'accountant', { contractId: contract, amountMinor: 150000, label: 'Solde', dueOn: at(60) }), 422, 'dépassement du montant');
  assert.ok((await database.query('SELECT 1 FROM unoa.invoice WHERE id = $1 AND account_id = $2', [invoice.invoiceId, ids.owner])).rows[0], 'facture au responsable de l’entreprise');

  // 4. Sponsored employees: limit, consent before follow-up.
  await okay(post('participants', 'owner', { contractId: contract, login: 'b2b.employee1' }));
  await okay(post('participants', 'owner', { contractId: contract, login: 'b2b.employee2' }));
  await status(post('participants', 'owner', { contractId: contract, login: 'b2b.employee3' }), 422, 'limite de participants');
  await status(post('participants', 'recruiter', { contractId: contract, login: 'b2b.employee3' }), 403, 'inscription par le responsable');
  let participants = (await companySide()).contracts.find(item => item.id === contract).participants;
  const me = await okay(get('/api/v1/b2b/me', 'employee1'));
  await status(post('participant-answer', 'employee2', { participantId: me.participations[0].id, accept: true }), 403, 'réponse par le collaborateur');
  await okay(post('participant-answer', 'employee1', { participantId: me.participations[0].id, accept: true }));
  const second2 = (await okay(get('/api/v1/b2b/me', 'employee2'))).participations[0].id;
  await okay(post('participant-answer', 'employee2', { participantId: second2, accept: false }));
  participants = (await companySide()).contracts.find(item => item.id === contract).participants;
  assert.equal(participants.find(row => row.name === 'B2B employee1').state, 'enrolled', 'suivi après accord');
  assert.equal(participants.find(row => row.name === 'B2B employee2').state, null, 'aucun suivi sans accord');
  assert.ok((await database.query('SELECT 1 FROM unoa.short_enrollment WHERE session_id = $1 AND account_id = $2', [session, ids.employee1])).rows[0], 'inscrit à la session');

  // 5. Innovation mission with a confidential student project.
  const innovation = (await okay(post('requests', 'owner', { companyId: company, kind: 'innovation', title: 'Application de suivi (test)', need: 'Concevoir une application de suivi des livraisons.', confidential: true }))).requestId;
  await okay(post('proposals', 'manager', { requestId: innovation, program: 'Projet tutoré de trois mois par une équipe d’étudiants.', currency: 'XOF', validUntil: at(30), lines: 'Encadrement ; 1 ; 400000' }));
  side = await companySide();
  await okay(post('accept-proposal', 'owner', { proposalId: side.requests.find(item => item.id === innovation).proposals[0].id }));
  const mission = (await okay(post('contracts', 'manager', { requestId: innovation, terms, totalMinor: 400000, startsOn: at(0), endsOn: at(90) }))).contractId;
  side = await companySide();
  const missionSha = side.contracts.find(item => item.id === mission).sha256;
  await status(post('projects', 'manager', { contractId: mission, title: 'Suivi des livraisons', brief: 'Application mobile hors ligne de suivi.', confidential: true, supervisorId: ids.supervisor }), 409, 'convention non signée');
  await okay(post('contract-sign', 'owner', { contractId: mission, party: 'company', sha256: missionSha }));
  await okay(post('contract-sign', 'signer', { contractId: mission, party: 'institution', sha256: missionSha }));
  await status(post('projects', 'manager', { contractId: mission, title: 'X', brief: 'Application mobile hors ligne de suivi.', confidential: true, supervisorId: ids.outsider }), 422, 'encadrant hors établissement');
  const project = (await okay(post('projects', 'manager', { contractId: mission, title: 'Suivi des livraisons', brief: 'Application mobile hors ligne de suivi.', confidential: true, supervisorId: ids.supervisor }))).projectId;
  await okay(post('project-members', 'supervisor', { projectId: project, login: 'b2b.student' }));
  await status(get(`/api/v1/b2b/projects/${project}`, 'outsider'), 403, 'projet confidentiel');
  await okay(get(`/api/v1/b2b/projects/${project}`, 'recruiter'));
  await okay(post('project-start', 'supervisor', { projectId: project }));
  await status(post('deliverables', 'outsider', { projectId: project, title: 'X', summary: 'Livrable intrus' }), 403, 'livrable par un membre');
  await okay(post('deliverables', 'student', { projectId: project, title: 'Prototype', summary: 'Prototype testé auprès de dix livreurs.', url: 'https://example.test/prototype' }));
  await status(post('project-review', 'recruiter', { projectId: project, rating: 5 }), 403, 'évaluation par le responsable');
  await okay(post('project-review', 'owner', { projectId: project, rating: 5, comment: 'Très utile' }));
  await okay(post('project-review', 'supervisor', { projectId: project, rating: 4 }));
  assert.equal((await okay(get(`/api/v1/b2b/projects/${project}`, 'student'))).project.state, 'evaluated');

  // 6. Applied research: clauses required.
  const research = (await okay(post('requests', 'owner', { companyId: company, kind: 'research', title: 'Capteurs agricoles (test)', need: 'Étudier la fiabilité de capteurs d’humidité à bas coût.' }))).requestId;
  await okay(post('proposals', 'manager', { requestId: research, program: 'Campagne de mesures sur deux saisons et analyse.', currency: 'XOF', validUntil: at(30), lines: 'Recherche ; 1 ; 900000' }));
  side = await companySide();
  await okay(post('accept-proposal', 'owner', { proposalId: side.requests.find(item => item.id === research).proposals[0].id }));
  await status(post('contracts', 'manager', { requestId: research, terms, totalMinor: 900000, startsOn: at(0), endsOn: at(365) }), 422, 'clauses de recherche');
  await okay(post('contracts', 'manager', { requestId: research, terms, totalMinor: 900000, startsOn: at(0), endsOn: at(365),
    ipClause: 'Résultats copropriété des parties, publication après soixante jours.', dataAccess: 'Données brutes conservées par l’établissement, accès sur demande motivée.' }));

  // 7. Interrupted funding blocks the agreement's actions.
  await status(post('funding', 'manager', { contractId: contract, funding: 'interrupted' }), 400, 'interruption motivée');
  await okay(post('funding', 'manager', { contractId: contract, funding: 'interrupted', note: 'Paiement de l’acompte en attente (test)' }));
  await status(post('participants', 'owner', { contractId: contract, login: 'b2b.employee3' }), 422, 'financement interrompu');
  await status(post('invoice', 'accountant', { contractId: contract, amountMinor: 50000, label: 'Solde', dueOn: at(60) }), 422, 'facturation suspendue');
  await okay(post('funding', 'manager', { contractId: contract, funding: 'ok' }));

  // 8. Scholarship within the pledge; interruption.
  const scholarship = (await okay(post('sponsorships', 'manager', { scopeId: univ.id, companyId: company, kind: 'scholarship', title: 'Bourse d’excellence (test)', currency: 'XOF', amountMinor: 500000 }))).sponsorshipId;
  await status(post('awards', 'manager', { sponsorshipId: scholarship, login: 'b2b.student', amountMinor: 200000, reason: 'Meilleure moyenne' }), 422, 'confirmation de l’entreprise');
  await okay(post('sponsor-confirm', 'owner', { sponsorshipId: scholarship }));
  await okay(post('awards', 'manager', { sponsorshipId: scholarship, login: 'b2b.student', amountMinor: 300000, reason: 'Meilleure moyenne (test)' }));
  await status(post('awards', 'manager', { sponsorshipId: scholarship, login: 'b2b.employee3', amountMinor: 250000, reason: 'Second' }), 422, 'montant engagé dépassé');
  await okay(post('sponsorship-state', 'manager', { sponsorshipId: scholarship, state: 'interrupted', note: 'Financement suspendu par l’entreprise (test)' }));
  await status(post('awards', 'manager', { sponsorshipId: scholarship, login: 'b2b.employee3', amountMinor: 100000, reason: 'Second' }), 422, 'financement interrompu');
  assert.ok((await database.query("SELECT 1 FROM unoa.notification WHERE account_id = $1 AND kind = 'b2b.award'", [ids.student])).rows[0], 'boursier prévenu');

  // 9. Career fair: validated stands, contacts with consent.
  const event = (await okay(post('events', 'manager', { scopeId: univ.id, title: 'Forum emplois (test)', description: 'Rencontres en ligne avec les entreprises partenaires.',
    startsAt: new Date(Date.now() + 864e5).toISOString().slice(0, 16), endsAt: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 16) }))).eventId;
  await status(post('stands', 'owner', { companyId: company, eventId: event, pitch: 'Nous recrutons des analystes.' }), 422, 'forum non publié');
  await okay(post('event-state', 'manager', { eventId: event, state: 'published' }));
  await okay(post('stands', 'recruiter', { companyId: company, eventId: event, pitch: 'Nous recrutons des analystes.', meetingUrl: 'https://example.test/stand' }));
  let events = await (await get('/forums')).text();
  assert.ok(!events.includes('Nous recrutons des analystes.'), 'stand non validé invisible');
  const stand = (await overview()).events.find(item => item.id === event).stands[0].id;
  await okay(post('stand-decision', 'manager', { standId: stand, decision: 'approved' }));
  events = await (await get('/forums')).text();
  assert.match(events, /Nous recrutons des analystes\./);
  await okay(post('register-event', 'student', { eventId: event }));
  await status(post('contact', 'student', { standId: stand, message: 'Intéressé par vos offres' }), 422, 'accord requis');
  await okay(post('contact', 'student', { standId: stand, message: 'Intéressé par vos offres', consent: true }));
  side = await companySide();
  assert.equal(side.stands[0].contacts[0].name, 'B2B student');

  // 10. Impact indicators.
  const impact = (await overview()).impact;
  assert.equal(impact.contracts, 3);
  assert.equal(impact.invoiced, 200000);
  assert.equal(impact.participants, 1);
  assert.equal(impact.delivered, 1);
  assert.equal(impact.rating, 4.5);
  assert.equal(impact.awarded, 300000);
  assert.equal(impact.registrations, 1);
  assert.equal(impact.contacts, 1);
  await status(get(`/api/v1/b2b/scopes?scopeId=${univ.id}`, 'owner'), 403, 'vue établissement réservée');
}
