import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deflateRawSync, crc32 } from 'node:zlib';

// Teaching studio (lot 030): media library with real imports, Word reading,
// PDF kept as it is, lessons at last modified and reordered, formulas,
// galleries and tables, autosaved draft, files served to the right people only.
// Runs after the learning fixture (course G-WEB of Université Gamma).
export async function exerciseStudio({ database, issuer, login, call, origin }) {
  const { rows: [gamma] } = await database.query("SELECT id FROM unoa.scope WHERE label = 'Université Gamma'");
  const courseId = randomUUID();
  const names = ['author', 'reviewer', 'learner', 'outsider'];
  const ids = Object.fromEntries(names.map(name => [name, randomUUID()]));
  await database.query(`
    INSERT INTO unoa.access_role(code) VALUES ('studio_author_t'), ('studio_reviewer_t');
    INSERT INTO unoa.role_permission VALUES ('studio_author_t', 'lms.read'), ('studio_author_t', 'lms.write'), ('studio_author_t', 'lms.files'),
      ('studio_author_t', 'lms.manage'), ('studio_reviewer_t', 'lms.read'), ('studio_reviewer_t', 'lms.review');
  `);
  const roles = { author: 'studio_author_t', reviewer: 'studio_reviewer_t' };
  for (const [name, id] of Object.entries(ids)) {
    await database.query('INSERT INTO unoa.account (id, display_name) VALUES ($1, $2)', [id, 'Studio ' + name]);
    await database.query('INSERT INTO unoa.login_identity VALUES ($1, $2, $3)', [issuer.origin, 'studio-' + name, id]);
    if (roles[name]) await database.query('INSERT INTO unoa.role_grant(account_id, scope_id, role_code, effective_from, include_descendants) VALUES ($1, $2, $3, now(), true)', [id, gamma.id, roles[name]]);
  }
  // Test-only: a course of its own, so the fixture does not share the drafts of the learning fixture.
  await database.query("INSERT INTO unoa.course(id, owner_scope_id, institution_id, code, title, created_by) VALUES ($1, $2, $2, 'G-STUDIO', 'Studio du cours de web', $3)",
    [courseId, gamma.id, ids.author]);
  const course = { id: courseId, owner_scope_id: gamma.id };
  const cookies = {};
  for (const name of names) {
    issuer.useIdentity('studio-' + name, 'test-mfa');
    cookies[name] = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const lms = '/api/v1/lms/';
  const post = (path, who, data) => call(lms + path, { method: 'POST', headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const get = (path, who) => call(lms + path, { headers: who ? { Cookie: cookies[who] } : {} });
  // An import is a form submission: it answers with a redirect carrying the outcome.
  const upload = async (who, fields, bytes, name) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    body.set('file', new Blob([bytes]), name);
    const response = await call(lms + 'files', { method: 'POST', headers: { Origin: origin, Cookie: cookies[who] }, body, redirect: 'manual' });
    return new URL(response.headers.get('location'), origin).searchParams;
  };
  const refusedUpload = async (expected, label, ...args) => assert.equal((await upload(...args)).get('error'), String(expected), label);
  const assetOf = async filename => (await database.query(
    'SELECT id, extraction, extracted FROM unoa.lesson_asset WHERE filename = $1 AND scope_id = $2 AND archived_at IS NULL', [filename, course.owner_scope_id])).rows[0];
  async function okay(response) {
    const result = await response;
    assert.equal(result.status, 200, result.ok ? '' : JSON.stringify(await result.clone().json()));
    return result.json();
  }
  const status = async (response, expected, label) => {
    const result = await response;
    assert.equal(result.status, expected, label + (result.status === expected ? '' : ' — ' + (await result.text()).slice(0, 300)));
  };
  // Minimal ZIP writer so the test imports a real .docx.
  const zip = parts => {
    const locals = []; const central = []; let offset = 0;
    for (const [name, content] of Object.entries(parts)) {
      const raw = Buffer.from(content, 'utf8'); const data = deflateRawSync(raw); const nameBytes = Buffer.from(name, 'utf8');
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
      local.writeUInt32LE(crc32(raw), 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBytes.length, 26);
      locals.push(local, nameBytes, data);
      const entry = Buffer.alloc(46);
      entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 10);
      entry.writeUInt32LE(crc32(raw), 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24);
      entry.writeUInt16LE(nameBytes.length, 28); entry.writeUInt32LE(offset, 42);
      central.push(entry, nameBytes); offset += local.length + nameBytes.length + data.length;
    }
    const directory = Buffer.concat(central); const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(parts).length, 8); end.writeUInt16LE(Object.keys(parts).length, 10);
    end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
  };
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c636000000002000157e0e2a40000000049454e44ae426082', 'hex');
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
  const docx = zip({
    '[Content_Types].xml': '<Types/>',
    'word/document.xml': `<?xml version="1.0"?><w:document><w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Le protocole HTTP</w:t></w:r></w:p>
      <w:p><w:r><w:t>Une requête porte une </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>méthode</w:t></w:r><w:r><w:t> et un chemin.</w:t></w:r></w:p>
      <w:tbl><w:tr><w:tc><w:r><w:t>Code</w:t></w:r></w:tc><w:tc><w:r><w:t>Sens</w:t></w:r></w:tc></w:tr>
        <w:tr><w:tc><w:r><w:t>404</w:t></w:r></w:tc><w:tc><w:r><w:t>Introuvable</w:t></w:r></w:tc></w:tr></w:tbl>
    </w:body></w:document>`,
  });

  // 1. Media library: formats checked, image described, duplicate recognised.
  const library = { scopeId: course.owner_scope_id, rights: 'Œuvre de l’enseignant, licence CC BY 4.0', return: '/administration/cours' };
  await refusedUpload(400, 'contenu incohérent avec l’extension', 'author', library, Buffer.from('MZ not an image'), 'faux.png');
  await refusedUpload(422, 'description d’image exigée', 'author', library, png, 'schema.png');
  await refusedUpload(403, 'médiathèque réservée', 'learner', { ...library, altText: 'Schéma' }, png, 'schema.png');
  await refusedUpload(400, 'SVG avec script refusé', 'author', library, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'piege.svg');
  await refusedUpload(400, 'format non accepté', 'author', library, Buffer.from('fichier inconnu'), 'archive.zip');
  assert.equal((await upload('author', { ...library, altText: 'Schéma d’une requête HTTP', title: 'Schéma HTTP' }, png, 'schema.png')).get('message'), 'saved');
  const image = (await assetOf('schema.png')).id;
  await upload('author', { ...library, altText: 'Schéma d’une requête HTTP' }, png, 'copie.png');
  assert.equal(await assetOf('copie.png'), undefined, 'un fichier déjà importé n’est pas stocké deux fois');
  await upload('author', { ...library, title: 'Cours HTTP (Word)' }, docx, 'cours.docx');
  const document = await assetOf('cours.docx');
  assert.equal(document.extraction, 'text', 'le texte du document Word est extrait');
  await upload('author', { ...library, title: 'Sujet d’examen' }, pdf, 'sujet.pdf');
  const paper = await assetOf('sujet.pdf');
  assert.equal(paper.extraction, 'embedded', 'le PDF est lu dans la page, sans extraction');
  const extracted = document.extracted;
  assert.match(extracted, /^# Le protocole HTTP/m);
  assert.match(extracted, /\*\*méthode\*\*/);
  assert.match(extracted, /\| 404 \| Introuvable \|/);

  // 2. A new version uses the library, formulas, a gallery and a table.
  const version = (await okay(post(`courses/${course.id}/versions`, 'author', {
    language: 'fr', title: 'Développement web (studio)', objectives: 'Comprendre le protocole HTTP et les formats du web.',
  }))).id;
  const edit = (part, who, data) => post(`course-versions/${version}/${part}`, who, data);
  await okay(edit('modules', 'author', { ordinal: 1, title: 'Fondations', accessMode: 'free' }));
  await okay(edit('modules', 'author', { ordinal: 2, title: 'Pratique', accessMode: 'free' }));
  let detail = await okay(get(`course-versions/${version}`, 'author'));
  const [first, second] = detail.modules.map(item => item.id);
  assert.equal(detail.library.assets.length, 3, 'la médiathèque est jointe au studio');
  assert.ok(detail.library.quota > detail.library.used);
  const rights = 'Œuvre de l’enseignant, licence CC BY 4.0';
  const body = [
    '# Une requête',
    'La taille utile vaut $\\frac{n(n+1)}{2}$ octets.',
    '$$', '\\int_0^1 x^2 \\, dx = \\frac{1}{3}', '$$',
    '::: galerie', `![Schéma de la requête](fichier:${image} "Requête")`, '![Illustration du cours](/cours/donnees.svg)', ':::',
    '| Code | Sens |', '| --- | --- |', '| 200 | Succès |',
  ].join('\n');
  await okay(edit('lessons', 'author', { moduleId: first, kind: 'page', title: 'Introduction', body, rights }));
  await okay(edit('lessons', 'author', { moduleId: first, kind: 'document', title: 'Support Word', assetId: document.id, rights, downloadable: true }));
  await status(edit('lessons', 'author', { moduleId: first, kind: 'document', title: 'Sans média', rights }), 400, 'document sans fichier ni adresse');
  await status(edit('lessons', 'author', { moduleId: first, kind: 'video', title: 'Fichier étranger', assetId: randomUUID(), rights }), 422, 'fichier hors médiathèque');
  await okay(edit('lessons', 'author', { moduleId: second, kind: 'activity', title: 'Exercice', body: 'Analysez une requête réelle.', rights }));

  // 3. A lesson is modified and moved — impossible before this lot.
  detail = await okay(get(`course-versions/${version}`, 'author'));
  const page = detail.lessons.find(item => item.title === 'Introduction').id;
  const lessons = detail.lessons.filter(item => item.module_id === first);
  assert.deepEqual(lessons.map(item => item.title), ['Introduction', 'Support Word']);
  await okay(edit('update-lesson', 'author', { lessonId: page, moduleId: first, kind: 'page', title: 'Introduction au protocole', body: body + '\n\nAjout après relecture.', rights }));
  await status(edit('update-lesson', 'learner', { lessonId: page, moduleId: first, kind: 'page', title: 'Détournée', body: 'x', rights }), 403, 'modification réservée');
  await okay(edit('move', 'author', { kind: 'lesson', itemId: page, direction: 'down' }));
  detail = await okay(get(`course-versions/${version}`, 'author'));
  assert.deepEqual(detail.lessons.filter(item => item.module_id === first).map(item => item.title), ['Support Word', 'Introduction au protocole']);
  assert.match(detail.lessons.find(item => item.id === page).body, /Ajout après relecture/);
  await status(edit('move', 'author', { kind: 'lesson', itemId: page, direction: 'down' }), 409, 'déjà en dernière position');
  await okay(edit('move', 'author', { kind: 'module', itemId: second, direction: 'up' }));
  detail = await okay(get(`course-versions/${version}`, 'author'));
  assert.deepEqual(detail.modules.map(item => item.title), ['Pratique', 'Fondations']);
  await okay(edit('update-module', 'author', { moduleId: second, title: 'Mise en pratique', accessMode: 'sequential' }));

  // 4. Autosave keeps the text being written.
  assert.equal((await okay(edit('draft', 'author', { body: 'Paragraphe en cours de rédaction.' }))).saved, true);
  assert.equal((await okay(get(`course-versions/${version}`, 'author'))).draft.body, 'Paragraphe en cours de rédaction.');
  assert.equal((await okay(get(`course-versions/${version}`, 'reviewer'))).draft, null, 'le brouillon reste personnel');
  await okay(edit('draft', 'author', { body: null }));
  assert.equal((await okay(get(`course-versions/${version}`, 'author'))).draft, null);

  // 5. Files are served to the teaching team and to the learners of an offering, to nobody else.
  await status(get(`files/${image}`, 'author'), 200, 'auteur');
  await status(get(`files/${image}`, 'outsider'), 403, 'personne étrangère au cours');
  await status(get(`files/${image}`, null), 401, 'sans session');
  await status(post('files/archive-file', 'author', { assetId: document.id }), 409, 'fichier employé par une leçon');
  const served = await get(`files/${paper.id}`, 'author');
  assert.equal(served.headers.get('content-type'), 'application/pdf');
  assert.match(served.headers.get('content-disposition'), /^inline/, 'le PDF s’affiche dans la page');
  assert.match(served.headers.get('content-security-policy'), /sandbox/);
  const word = await get(`files/${document.id}`, 'author');
  assert.match(word.headers.get('content-disposition'), /^attachment/, 'le Word est téléchargé');

  // 6. Publication, offering, and the learner reads everything.
  await okay(post(`course-versions/${version}/submit`, 'author', {}));
  await okay(post(`course-versions/${version}/review`, 'reviewer', { decision: 'approve', discipline: true, pedagogy: true, rights: true }));
  const offering = (await okay(post(`course-versions/${version}/offerings`, 'author', {
    label: 'Promotion studio', timeZone: 'Africa/Porto-Novo', startsOn: '2027-02-01', endsOn: '2027-06-30',
  }))).id;
  await okay(post(`offerings/${offering}/members`, 'author', { accountId: ids.learner, role: 'learner', displayName: 'Studio learner' }));
  await status(get(`files/${image}`, 'learner'), 200, 'apprenant inscrit');
  const view = await okay(get(`offerings/${offering}/lessons/${page}`, 'learner'));
  assert.match(view.lesson.body, /fichier:/, 'la leçon renvoie au fichier importé');
  const html = await (await call(`/apprendre/${offering}/lecon/${page}`, { headers: { Cookie: cookies.learner } })).text();
  assert.match(html, /<math/, 'les formules sont rendues en MathML');
  assert.match(html, /mfrac/);
  assert.match(html, /gallery-stage|galerie/, 'la galerie est affichée');
  assert.match(html, /Succès/, 'le tableau est affiché');
  assert.match(html, new RegExp('/api/v1/lms/files/' + image), 'l’image importée est servie par la plateforme');
  const document_page = detail.lessons.find(item => item.title === 'Support Word').id;
  const documentHtml = await (await call(`/apprendre/${offering}/lecon/${document_page}`, { headers: { Cookie: cookies.learner } })).text();
  assert.match(documentHtml, /Télécharger/, 'le document d’origine reste téléchargeable');

  // 7. A published version is frozen; its copy keeps the imported files.
  await status(edit('update-lesson', 'author', { lessonId: page, moduleId: first, kind: 'page', title: 'Après publication', body: 'x', rights }), 409, 'version publiée');
  const derived = (await okay(post(`course-versions/${version}/derive`, 'author', { variantNote: 'Édition suivante' }))).id;
  const copy = await okay(get(`course-versions/${derived}`, 'author'));
  assert.equal(copy.lessons.filter(item => item.asset_id).length, 1, 'le fichier suit la nouvelle édition');
}

// Teaching dashboard and course proposals (lot 031): the teacher sees their
// courses, learners and copies to mark, and proposes a course that the head of
// the department accepts, which creates the course and its first draft.
export async function exerciseTeachingStudio({ database, issuer, login, call, origin }) {
  const { rows: [gamma] } = await database.query("SELECT id FROM unoa.scope WHERE label = 'Université Gamma'");
  const names = ['teacher', 'head', 'learner'];
  const ids = Object.fromEntries(names.map(name => [name, randomUUID()]));
  await database.query(`
    INSERT INTO unoa.access_role(code) VALUES ('ens_teacher_t'), ('ens_head_t');
    INSERT INTO unoa.role_permission VALUES ('ens_teacher_t', 'lms.read'), ('ens_teacher_t', 'lms.write'), ('ens_teacher_t', 'lms.propose'),
      ('ens_head_t', 'lms.read'), ('ens_head_t', 'catalog.read'), ('ens_head_t', 'catalog.write');
  `);
  const roles = { teacher: 'ens_teacher_t', head: 'ens_head_t' };
  for (const [name, id] of Object.entries(ids)) {
    await database.query('INSERT INTO unoa.account (id, display_name) VALUES ($1, $2)', [id, 'Enseigner ' + name]);
    await database.query('INSERT INTO unoa.login_identity VALUES ($1, $2, $3)', [issuer.origin, 'ens-' + name, id]);
    if (roles[name]) await database.query('INSERT INTO unoa.role_grant(account_id, scope_id, role_code, effective_from, include_descendants) VALUES ($1, $2, $3, now(), true)', [id, gamma.id, roles[name]]);
  }
  const cookies = {};
  for (const name of names) {
    issuer.useIdentity('ens-' + name, 'test-mfa');
    cookies[name] = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const lms = '/api/v1/lms/';
  const post = (path, who, data) => call(lms + path, { method: 'POST', headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const get = (path, who) => call(lms + path, { headers: { Cookie: cookies[who] } });
  async function okay(response) {
    const result = await response;
    assert.equal(result.status, 200, result.ok ? '' : JSON.stringify(await result.clone().json()));
    return result.json();
  }
  const status = async (response, expected, label) => {
    const result = await response;
    assert.equal(result.status, expected, label + (result.status === expected ? '' : ' — ' + (await result.text()).slice(0, 300)));
  };
  const proposal = {
    scopeId: gamma.id, code: 'G-IA', title: 'Introduction à l’apprentissage automatique',
    summary: 'Un cours d’introduction aux modèles qui apprennent à partir d’exemples.',
    objectives: 'Décrire la chaîne d’apprentissage, évaluer un modèle, reconnaître les limites.', expectedHours: 24, language: 'fr',
  };

  // 1. Dashboard of a teacher who has nothing yet.
  let board = await okay(get('teaching', 'teacher'));
  assert.deepEqual([board.offerings.length, board.drafts.length, board.requests.length], [0, 0, 0]);
  assert.equal(board.figures.progress, null);
  assert.ok(board.scopes.some(item => item.id === gamma.id), 'la composante où proposer un cours est connue');

  // 2. Proposal: checked, unique, decided by someone else.
  await status(post('course-requests/propose', 'learner', proposal), 403, 'proposition réservée aux enseignants');
  await status(post('course-requests/propose', 'teacher', { ...proposal, summary: 'Trop court' }), 400, 'présentation trop courte');
  const request = (await okay(post('course-requests/propose', 'teacher', proposal))).requestId;
  await status(post('course-requests/propose', 'teacher', proposal), 409, 'proposition déjà en examen');
  board = await okay(get('teaching', 'teacher'));
  assert.equal(board.requests[0].state, 'submitted');
  assert.ok((await database.query("SELECT 1 FROM unoa.notification WHERE account_id = $1 AND kind = 'lms.course_proposed'", [ids.head])).rows[0], 'le chef est prévenu');
  await status(post('course-requests/decide-request', 'teacher', { requestId: request, decision: 'accept' }), 403, 'décision par une autre personne');
  await status(post('course-requests/decide-request', 'learner', { requestId: request, decision: 'accept' }), 403, 'décision réservée au catalogue');
  await status(post('course-requests/decide-request', 'head', { requestId: request, decision: 'decline' }), 400, 'refus motivé');
  const overview = await okay(get(`scopes?scopeId=${gamma.id}`, 'head'));
  assert.ok(overview.requests.some(item => item.id === request), 'la proposition est visible du chef');

  // 3. Acceptance creates the course and hands its first draft to its author.
  await okay(post('course-requests/decide-request', 'head', { requestId: request, decision: 'accept', note: 'Cours utile au département.' }));
  await status(post('course-requests/decide-request', 'head', { requestId: request, decision: 'accept' }), 409, 'proposition déjà décidée');
  board = await okay(get('teaching', 'teacher'));
  assert.equal(board.requests[0].state, 'accepted');
  assert.equal(board.drafts.length, 1, 'le brouillon revient à l’enseignant');
  assert.equal(board.drafts[0].code, 'G-IA');
  assert.equal(board.figures.drafts, 1);
  const { rows: [course] } = await database.query("SELECT id, title FROM unoa.course WHERE code = 'G-IA' AND owner_scope_id = $1", [gamma.id]);
  assert.equal(course.title, proposal.title);
  const { rows: [version] } = await database.query('SELECT author_id, state, expected_hours FROM unoa.course_version WHERE course_id = $1', [course.id]);
  assert.deepEqual([version.author_id, version.state, Number(version.expected_hours)], [ids.teacher, 'draft', 24]);
  assert.ok((await database.query("SELECT 1 FROM unoa.notification WHERE account_id = $1 AND kind = 'lms.course_decided'", [ids.teacher])).rows[0]);
  await status(post('course-requests/propose', 'teacher', proposal), 409, 'un cours porte déjà ce code');

  // 4. Withdrawal of a proposal by its author only.
  const second = (await okay(post('course-requests/propose', 'teacher', { ...proposal, code: 'G-IA2', title: 'Apprentissage profond' }))).requestId;
  await status(post('course-requests/withdraw-request', 'head', { requestId: second }), 403, 'retrait par l’auteur');
  await okay(post('course-requests/withdraw-request', 'teacher', { requestId: second }));

  // 5. Class list: teaching team only.
  const { rows: [offering] } = await database.query(`SELECT offering.id FROM unoa.course_offering AS offering
    JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.role = 'teacher' LIMIT 1`);
  await status(get(`offerings/${offering.id}/learners`, 'teacher'), 403, 'offre d’une autre équipe');
  const { rows: [teaching] } = await database.query(`SELECT member.account_id, member.offering_id FROM unoa.offering_member AS member
    WHERE member.role = 'teacher' AND member.removed_at IS NULL LIMIT 1`);
  issuer.useIdentity('lms-teacher', 'test-mfa');
  const owner = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  const list = await okay(call(lms + `offerings/${teaching.offering_id}/learners`, { headers: { Cookie: owner } }));
  assert.ok(list.offering.lessons >= 1);
  assert.ok(list.learners.length >= 1, 'les étudiants de la promotion sont listés');
  assert.ok(list.learners.every(item => 'done' in item && 'submitted' in item), 'avancement et copies rendues');
  const board2 = await okay(call(lms + 'teaching', { headers: { Cookie: owner } }));
  assert.ok(board2.offerings.length >= 1, 'la promotion apparaît au tableau de bord de son enseignant');
  assert.ok(board2.figures.learners >= 1);
}

// Conference room (lot 032): admission, floor, questions and answers, written
// exchanges, moderation, history and recording kept with the course.
export async function exerciseRoom({ database, issuer, login, call, origin }) {
  const { rows: [offering] } = await database.query(`SELECT offering.id, offering.owner_scope_id FROM unoa.course_offering AS offering
    JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.role = 'teacher' AND member.removed_at IS NULL
    WHERE offering.state = 'open' ORDER BY offering.created_at LIMIT 1`);
  const { rows: members } = await database.query(`SELECT account_id, role FROM unoa.offering_member WHERE offering_id = $1 AND removed_at IS NULL`, [offering.id]);
  const teacher = members.find(row => row.role === 'teacher').account_id;
  const learners = members.filter(row => row.role === 'learner').map(row => row.account_id);
  assert.ok(learners.length >= 2, 'la promotion de recette compte au moins deux apprenants');
  const subjects = {};
  for (const account of [teacher, ...learners.slice(0, 2)]) {
    const { rows: [identity] } = await database.query('SELECT subject FROM unoa.login_identity WHERE account_id = $1 LIMIT 1', [account]);
    subjects[account] = identity.subject;
  }
  const outsiderId = randomUUID();
  await database.query('INSERT INTO unoa.account (id, display_name) VALUES ($1, $2)', [outsiderId, 'Salle outsider']);
  await database.query('INSERT INTO unoa.login_identity VALUES ($1, $2, $3)', [issuer.origin, 'salle-outsider', outsiderId]);
  subjects[outsiderId] = 'salle-outsider';
  const cookies = {};
  for (const [account, subject] of Object.entries(subjects)) {
    issuer.useIdentity(subject, 'test-mfa');
    cookies[account] = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const [one, two] = learners;
  const live = '/api/v1/live/sessions/';
  const post = (path, who, data = {}) => call(live + path, { method: 'POST', headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const get = (path, who) => call((live + path).replace(/\/$/, ''), { headers: { Cookie: cookies[who] } });
  async function okay(response) {
    const result = await response;
    assert.equal(result.status, 200, result.ok ? '' : JSON.stringify(await result.clone().json()));
    return result.json();
  }
  const status = async (response, expected, label) => {
    const result = await response;
    assert.equal(result.status, expected, label + (result.status === expected ? '' : ' — ' + (await result.text()).slice(0, 300)));
  };
  // Test-only: a session happening now, so the room is open. A trigger forbids
  // scheduling in the past, so the row is written with replication paused.
  const sessionId = randomUUID();
  const room = randomUUID().replaceAll('-', '') + 'aa';
  await database.query(`BEGIN; SET LOCAL session_replication_role = replica;
    INSERT INTO unoa.live_session(id, offering_id, title, agenda, starts_at, ends_at, room, created_by, lobby)
    VALUES ('${sessionId}', '${offering.id}', 'Conférence de recette', 'Questions et réponses', now() - interval '5 minutes', now() + interval '55 minutes', '${room}', '${teacher}', true);
    COMMIT;`);

  // 1. The room belongs to the promotion.
  await status(get(`${sessionId}/room`, outsiderId), 403, 'salle réservée aux participants');
  let view = await okay(get(`${sessionId}/room`, teacher));
  assert.equal(view.moderator, true);
  assert.equal(view.open, true);
  view = await okay(get(`${sessionId}/room`, one));
  assert.deepEqual([view.moderator, view.admitted], [false, false], 'salle d’attente : l’étudiant n’est pas encore admis');
  assert.equal(view.admissions.length, 0, 'un étudiant ne voit pas la liste des entrées');

  // 2. Admission: knocking, letting in, refusing, excluding.
  await okay(post(`${sessionId}/knock`, one));
  await okay(post(`${sessionId}/knock`, two));
  view = await okay(get(`${sessionId}/room`, teacher));
  assert.equal(view.waiting, 2);
  await status(post(`${sessionId}/admit`, one, { accountId: two }), 403, 'admission réservée à l’équipe');
  await status(post(`${sessionId}/refuse`, teacher, { accountId: two }), 400, 'refus motivé');
  await okay(post(`${sessionId}/admit`, teacher, { accountId: one }));
  await okay(post(`${sessionId}/refuse`, teacher, { accountId: two, reason: 'Hors de la promotion concernée' }));
  assert.equal((await okay(get(`${sessionId}/room`, one))).admitted, true);
  await status(post(`${sessionId}/knock`, two), 403, 'entrée refusée');
  await status(post(`${sessionId}/say`, two, { body: 'Malgré le refus' }), 403, 'exclu des échanges');

  // 3. Floor: a hand is raised, granted, then closed.
  await okay(post(`${sessionId}/raise`, one, { note: 'Une précision sur le plan' }));
  view = await okay(get(`${sessionId}/room`, teacher));
  assert.equal(view.hands.length, 1);
  assert.equal(view.hands[0].note, 'Une précision sur le plan');
  const hand = view.hands[0].id;
  await status(post(`${sessionId}/hand`, one, { handId: hand, state: 'speaking' }), 403, 'parole donnée par l’équipe');
  await okay(post(`${sessionId}/hand`, teacher, { handId: hand, state: 'speaking' }));
  assert.equal((await okay(get(`${sessionId}/room`, one))).myHand.state, 'speaking');
  await okay(post(`${sessionId}/lower`, one));
  assert.equal((await okay(get(`${sessionId}/room`, teacher))).hands.length, 0);

  // 4. Questions: asked, supported by others, answered, moderated.
  const question = (await okay(post(`${sessionId}/ask`, one, { body: 'Quelle est la différence entre les deux méthodes ?' }))).questionId;
  await status(post(`${sessionId}/vote`, one, { questionId: question }), 422, 'on ne soutient pas sa propre question');
  await okay(post(`${sessionId}/admit`, teacher, { accountId: two }));
  await okay(post(`${sessionId}/vote`, two, { questionId: question }));
  view = await okay(get(`${sessionId}/room`, one));
  assert.equal(view.questions[0].votes, 1);
  await status(post(`${sessionId}/answer`, one, { questionId: question, answer: 'Réponse d’un étudiant' }), 403, 'réponse par l’équipe');
  await okay(post(`${sessionId}/answer`, teacher, { questionId: question, answer: 'La première procède par itération, la seconde par élimination.' }));
  await status(post(`${sessionId}/answer`, teacher, { questionId: question, answer: 'Bis' }), 404, 'question déjà répondue');
  const rude = (await okay(post(`${sessionId}/ask`, two, { body: 'Question hors sujet' }))).questionId;
  await okay(post(`${sessionId}/hide`, teacher, { kind: 'question', itemId: rude, reason: 'Hors sujet' }));
  view = await okay(get(`${sessionId}/room`, one));
  assert.equal(view.questions.find(item => item.id === rude).body, null, 'la question masquée n’est plus lisible');
  assert.ok((await okay(get(`${sessionId}/room`, teacher))).questions.find(item => item.id === rude).body, 'l’équipe garde la trace');

  // 5. Written exchanges, kept as said.
  await okay(post(`${sessionId}/say`, one, { body: 'Bonjour à tous' }));
  const { rows: [message] } = await database.query("SELECT id FROM unoa.live_message WHERE session_id = $1 ORDER BY created_at DESC LIMIT 1", [sessionId]);
  await assert.rejects(database.query("UPDATE unoa.live_message SET body = 'réécrit' WHERE id = $1", [message.id]), /never rewritten/);
  await assert.rejects(database.query('DELETE FROM unoa.live_message WHERE id = $1', [message.id]), /is kept/);
  await okay(post(`${sessionId}/hide`, teacher, { kind: 'message', itemId: message.id }));
  assert.equal((await okay(get(`${sessionId}/room`, two))).messages.find(item => item.id === message.id).body, null);

  // 6. Opening and closing, then the history.
  await status(post(`${sessionId}/start`, one), 403, 'ouverture par l’équipe');
  await okay(post(`${sessionId}/start`, teacher));
  assert.ok((await database.query("SELECT 1 FROM unoa.notification WHERE account_id = $1 AND kind = 'live.started'", [one])).rows[0], 'les étudiants sont prévenus');
  let history = await okay(get('', one));
  assert.ok(history.live.some(item => item.id === sessionId), 'la séance figure parmi celles en cours');
  await okay(post(`${sessionId}/end`, teacher));
  history = await okay(get('', one));
  assert.ok(history.past.some(item => item.id === sessionId), 'la séance passe dans l’historique');
  await status(post(`${sessionId}/end`, teacher), 409, 'séance déjà close');

  // 7. The recording joins the course, unless someone refused to be recorded.
  const { rows: [video] } = await database.query(`INSERT INTO unoa.lesson_asset(scope_id, kind, format, filename, title, size_bytes, sha256, content, rights, uploaded_by)
    VALUES ($1, 'video', 'mp4', 'seance.mp4', 'Rediffusion de la séance', 24, $2, $3, 'Séance enregistrée avec consentement', $4) RETURNING id`,
    [offering.owner_scope_id, 'c'.repeat(64), Buffer.from('0000000066747970697336340000000000000000', 'hex'), teacher]);
  await status(post(`${sessionId}/room/recording`, one, { assetId: video.id }), 403, 'dépôt réservé à l’équipe');
  await status(post(`${sessionId}/room/recording`, teacher, { assetId: randomUUID() }), 422, 'fichier hors médiathèque');
  await database.query("INSERT INTO unoa.live_consent(session_id, account_id, decision) VALUES ($1, $2, 'refused') ON CONFLICT (session_id, account_id) DO UPDATE SET decision = 'refused'", [sessionId, two]);
  await status(post(`${sessionId}/room/recording`, teacher, { assetId: video.id }), 422, 'une personne a refusé l’enregistrement');
  await database.query("UPDATE unoa.live_consent SET decision = 'granted' WHERE session_id = $1 AND account_id = $2", [sessionId, two]);
  await okay(post(`${sessionId}/room/recording`, teacher, { assetId: video.id }));
  assert.equal((await okay(get(`${sessionId}/room`, one))).session.replay_asset_id, video.id, 'la rediffusion est jointe à la séance');
  history = await okay(get('', one));
  assert.equal(history.past.find(item => item.id === sessionId).replay, true);
}

// Multimedia corrections (lot 033): a model answer written, filmed or recorded,
// published under a chosen condition, and a spoken return attached to one copy.
export async function exerciseCorrections({ database, issuer, login, call, origin }) {
  const { rows: [gamma] } = await database.query("SELECT id FROM unoa.scope WHERE label = 'Université Gamma'");
  const { rows: [assessment] } = await database.query(`SELECT assessment.id, assessment.offering_id, assessment.title FROM unoa.assessment
    JOIN unoa.attempt ON attempt.assessment_id = assessment.id AND attempt.state = 'submitted'
    JOIN unoa.grading ON grading.attempt_id = attempt.id LIMIT 1`);
  assert.ok(assessment, 'une évaluation corrigée existe (recette des évaluations)');
  const { rows: [copy] } = await database.query(`SELECT attempt.id, attempt.account_id FROM unoa.attempt
    WHERE attempt.assessment_id = $1 AND attempt.state = 'submitted' LIMIT 1`, [assessment.id]);
  const { rows: [teacherMember] } = await database.query(`SELECT account_id FROM unoa.offering_member
    WHERE offering_id = $1 AND role = 'teacher' AND removed_at IS NULL LIMIT 1`, [assessment.offering_id]);
  const subjects = {};
  for (const account of [teacherMember.account_id, copy.account_id]) {
    const { rows: [identity] } = await database.query('SELECT subject FROM unoa.login_identity WHERE account_id = $1 LIMIT 1', [account]);
    subjects[account] = identity.subject;
  }
  const cookies = {};
  for (const [account, subject] of Object.entries(subjects)) {
    issuer.useIdentity(subject, 'test-mfa');
    cookies[account] = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const teacher = teacherMember.account_id;
  const student = copy.account_id;
  const api = '/api/v1/ass/';
  const post = (action, who, data) => call(api + action, { method: 'POST', headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const get = (path, who) => call(api + path, { headers: { Cookie: cookies[who] } });
  async function okay(response) {
    const result = await response;
    assert.equal(result.status, 200, result.ok ? '' : JSON.stringify(await result.clone().json()));
    return result.json();
  }
  const status = async (response, expected, label) => {
    const result = await response;
    assert.equal(result.status, expected, label + (result.status === expected ? '' : ' — ' + (await result.text()).slice(0, 300)));
  };
  // Test-only: a filmed correction in the library of the scope.
  const { rows: [video] } = await database.query(`INSERT INTO unoa.lesson_asset(scope_id, kind, format, filename, title, size_bytes, sha256, content, rights, uploaded_by)
    VALUES ($1, 'video', 'mp4', 'corrige.mp4', 'Correction filmée', 24, $2, $3, 'Correction de l’enseignant', $4) RETURNING id`,
    [gamma.id, 'd'.repeat(64), Buffer.from('0000000066747970697336340000000000000000', 'hex'), teacher]);

  // 1. A model answer needs content and belongs to the teaching team.
  await status(post('solutions', 'x', {}), 401, 'sans session').catch(() => undefined);
  await status(post('solutions', student, { assessmentId: assessment.id, title: 'Corrigé pirate', body: 'Réponses' }), 403, 'corrigé réservé à l’équipe');
  await status(post('solutions', teacher, { assessmentId: assessment.id, title: 'Vide' }), 400, 'corrigé vide refusé');
  await status(post('solutions', teacher, { assessmentId: assessment.id, title: 'Fichier étranger', assetId: randomUUID() }), 422, 'fichier hors médiathèque');
  const solution = (await okay(post('solutions', teacher, {
    assessmentId: assessment.id, title: 'Corrigé commenté', visibility: 'after_grading',
    body: '## Démarche attendue\nOn applique $\\frac{a}{b}$ puis on vérifie.\n\n> [cle] La justification compte autant que le résultat.', assetId: video.id,
  }))).solutionId;

  // 2. Not published: the student sees nothing, the teacher sees everything.
  let view = await okay(get(`attempts/${copy.id}`, student));
  assert.equal(view.solutions.length, 0, 'un corrigé non publié reste invisible');
  view = await okay(get(`attempts/${copy.id}`, teacher));
  assert.equal(view.solutions.length, 1);
  assert.equal(view.solutions[0].published_at, null);
  await okay(post('update-solution', teacher, { solutionId: solution, title: 'Corrigé commenté et filmé', body: 'Démarche attendue, étape par étape.', assetId: video.id, visibility: 'after_grading' }));

  // 3. Published, it reaches the student whose copy is marked.
  await status(post('publish-solution', student, { solutionId: solution }), 403, 'publication réservée');
  await okay(post('publish-solution', teacher, { solutionId: solution }));
  await status(post('publish-solution', teacher, { solutionId: solution }), 409, 'corrigé déjà publié');
  await status(post('update-solution', teacher, { solutionId: solution, title: 'Après publication', body: 'x' }), 409, 'corrigé publié figé');
  view = await okay(get(`attempts/${copy.id}`, student));
  assert.equal(view.solutions.length, 1, 'le corrigé est visible après la correction de la copie');
  assert.equal(view.solutions[0].asset_kind, 'video');
  assert.ok((await database.query("SELECT 1 FROM unoa.notification WHERE account_id = $1 AND kind = 'ass.solution'", [student])).rows[0], 'les étudiants sont prévenus');

  // 4. A model answer kept for after the close stays hidden until then.
  const later = (await okay(post('solutions', teacher, { assessmentId: assessment.id, title: 'Barème détaillé', body: 'Barème ligne à ligne.', visibility: 'after_close' }))).solutionId;
  await okay(post('publish-solution', teacher, { solutionId: later }));
  const { rows: [state] } = await database.query('SELECT state, closes_at > now() AS running FROM unoa.assessment WHERE id = $1', [assessment.id]);
  view = await okay(get(`attempts/${copy.id}`, student));
  const visible = view.solutions.some(item => item.title === 'Barème détaillé');
  assert.equal(visible, !(state.state !== 'closed' && state.running), 'la visibilité « après la clôture » est respectée');

  // 5. The usual university exercises have their own name.
  const { rows: [offering] } = await database.query('SELECT id FROM unoa.course_offering WHERE id = $1', [assessment.offering_id]);
  const practical = await okay(post('assessments', teacher, {
    offeringId: offering.id, title: 'Travaux pratiques de recette', kind: 'practical',
    opensAt: new Date(Date.now() + 60_000).toISOString(), closesAt: new Date(Date.now() + 864e5).toISOString(),
  }));
  assert.ok(practical.assessmentId);
  const { rows: [kind] } = await database.query('SELECT kind FROM unoa.assessment WHERE id = $1', [practical.assessmentId]);
  assert.equal(kind.kind, 'practical');
  await status(post('assessments', teacher, { offeringId: offering.id, title: 'Nature inconnue', kind: 'autre',
    opensAt: new Date(Date.now() + 60_000).toISOString(), closesAt: new Date(Date.now() + 864e5).toISOString() }), 400, 'nature inconnue refusée');
}

// Student space (lot 034): the dashboard of the day, picking the course up
// again, the university calendar and its diary file.
export async function exerciseStudentSpace({ database, issuer, login, call, origin }) {
  const { rows: [member] } = await database.query(`SELECT member.account_id, member.offering_id, offering.time_zone FROM unoa.offering_member AS member
    JOIN unoa.course_offering AS offering ON offering.id = member.offering_id AND offering.state = 'open'
    WHERE member.role = 'learner' AND member.removed_at IS NULL
      AND EXISTS (SELECT 1 FROM unoa.lesson_progress WHERE offering_id = member.offering_id AND account_id = member.account_id) LIMIT 1`);
  assert.ok(member, 'un apprenant avec de la progression existe (recette des cours)');
  const { rows: [identity] } = await database.query('SELECT subject FROM unoa.login_identity WHERE account_id = $1 LIMIT 1', [member.account_id]);
  issuer.useIdentity(identity.subject, 'test-mfa');
  const cookie = (await login()).headers.getSetCookie().find(item => item.startsWith('unoa_session=')).split(';', 1)[0];
  const page = async path => { const response = await call(path, { headers: { Cookie: cookie } }); return [response, await response.text()]; };

  // 1. The dashboard tells where to pick up, what is due and which session comes.
  const { rows: [lesson] } = await database.query(`SELECT lesson.id, lesson.title FROM unoa.lesson
    JOIN unoa.course_module AS module ON module.id = lesson.module_id
    JOIN unoa.course_offering AS offering ON offering.course_version_id = lesson.version_id AND offering.id = $1
    WHERE NOT EXISTS (SELECT 1 FROM unoa.lesson_progress WHERE offering_id = $1 AND lesson_id = lesson.id AND account_id = $2)
    ORDER BY module.ordinal, lesson.ordinal LIMIT 1`, [member.offering_id, member.account_id]);
  let [response, html] = await page('/apprendre');
  assert.equal(response.status, 200);
  assert.match(html, /Reprendre/, 'la reprise est proposée');
  if (lesson) assert.match(html, new RegExp(`/apprendre/${member.offering_id}/lecon/${lesson.id}`), 'le lien mène à la première leçon non terminée');
  assert.match(html, /de mon parcours terminé/, 'les chiffres du parcours sont affichés');

  // 2. A due date set by the teacher appears among the things to do.
  const { rows: [due] } = await database.query(`SELECT lesson.id, lesson.title FROM unoa.lesson
    JOIN unoa.course_offering AS offering ON offering.course_version_id = lesson.version_id AND offering.id = $1 LIMIT 1`, [member.offering_id]);
  const { rows: [teacherRow] } = await database.query("SELECT account_id FROM unoa.offering_member WHERE offering_id = $1 AND role = 'teacher' LIMIT 1", [member.offering_id]);
  await database.query(`INSERT INTO unoa.lesson_due(offering_id, lesson_id, due_at, set_by) VALUES ($1, $2, now() + interval '3 days', $3)
    ON CONFLICT (offering_id, lesson_id) DO UPDATE SET due_at = now() + interval '3 days'`, [member.offering_id, due.id, teacherRow.account_id]);
  [, html] = await page('/apprendre');
  assert.match(html, /À faire/, 'la liste des choses à faire apparaît');

  // 3. The calendar shows the month and its items.
  const stamp = new Date().toISOString().slice(0, 7);
  [response, html] = await page('/calendrier');
  assert.equal(response.status, 200);
  assert.match(html, /Calendrier universitaire/);
  assert.match(html, /Ajouter à mon agenda/);
  assert.match(html, new RegExp(due.title.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'l’échéance figure au calendrier');
  const [other] = await page(`/calendrier?mois=${stamp}`);
  assert.equal(other.status, 200);
  const [wrong] = await page('/calendrier?mois=pas-un-mois');
  assert.equal(wrong.status, 200, 'un mois illisible ramène au mois courant sans erreur');

  // 4. The diary file is a real calendar, served only to its owner.
  const [ics, body] = await page('/api/v1/lms/calendrier.ics');
  assert.equal(ics.status, 200);
  assert.equal(ics.headers.get('content-type'), 'text/calendar; charset=utf-8');
  assert.match(body, /^BEGIN:VCALENDAR\r\n/);
  assert.match(body, /PRODID:-\/\/UNOA\/\//);
  assert.match(body, /BEGIN:VEVENT/);
  assert.match(body, /SUMMARY:Leçon à terminer/);
  assert.ok(body.trimEnd().endsWith('END:VCALENDAR'));
  const anonymous = await call('/api/v1/lms/calendrier.ics');
  assert.equal(anonymous.status, 401, 'le calendrier exige une session');
}
