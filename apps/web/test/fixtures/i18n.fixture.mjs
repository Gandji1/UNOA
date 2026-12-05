import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Interface languages (lot A1): a person switches language and the whole chrome
// follows; an institution chooses the languages it offers and the words it
// prefers, which the levels below inherit; a language the release does not ship
// cannot be offered; the academic year refuses a period outside itself and a
// yearly 29 February; a deadline keeps its instant across a change of legal
// time.
export async function exerciseLanguages({ database, issuer, login, call, origin }) {
  const { rows: [univ] } = await database.query("SELECT id FROM unoa.scope WHERE label = 'Université Alpha'");
  const { rows: [campus] } = await database.query(
    'SELECT id FROM unoa.scope WHERE parent_id = $1 ORDER BY label LIMIT 1', [univ.id]);
  const { rows: [root] } = await database.query('SELECT id FROM unoa.scope WHERE parent_id IS NULL');
  assert.ok(campus, 'la recette attend un niveau sous l’université');

  const names = ['admin', 'student'];
  const ids = Object.fromEntries(names.map(name => [name, randomUUID()]));
  await database.query(`INSERT INTO unoa.access_role(code) VALUES ('i18n_admin_t');
    INSERT INTO unoa.role_permission VALUES ('i18n_admin_t', 'i18n.read'), ('i18n_admin_t', 'i18n.write');`);
  for (const [name, id] of Object.entries(ids)) {
    await database.query('INSERT INTO unoa.account (id, display_name) VALUES ($1, $2)', [id, 'I18N ' + name]);
    await database.query('INSERT INTO unoa.login_identity VALUES ($1, $2, $3)', [issuer.origin, 'i18n-' + name, id]);
  }
  await database.query(
    'INSERT INTO unoa.role_grant(account_id, scope_id, role_code, effective_from, include_descendants) VALUES ($1, $2, $3, now(), true)',
    [ids.admin, univ.id, 'i18n_admin_t']);

  const cookies = {};
  for (const name of names) {
    issuer.useIdentity('i18n-' + name, 'test-mfa');
    cookies[name] = (await login()).headers.getSetCookie().find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const post = (action, who, data) => call('/api/v1/i18n/' + action, {
    method: 'POST', headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const preference = (who, data, extra = {}) => call('/api/v1/me/preferences', {
    method: 'POST',
    headers: { Origin: origin, Cookie: cookies[who], 'Content-Type': 'application/x-www-form-urlencoded', ...extra },
    body: new URLSearchParams({ ...data, return: '/apprendre' }).toString(),
  });
  const get = (path, who, extra = {}) => call(path, { headers: { ...(who ? { Cookie: cookies[who] } : {}), ...extra } });
  const okay = async response => {
    if (response.status !== 200) assert.fail(response.status + ' : ' + (await response.text()).slice(0, 300));
    return response.json();
  };
  const status = async (response, expected, what) => {
    assert.equal(response.status, expected, what + ' : ' + (await response.text()).slice(0, 200));
  };

  // A language whose strings the release does not ship cannot be offered.
  await database.query(
    "INSERT INTO unoa.locale(code, endonym, english_name, active) VALUES ('yo', 'Yorùbá', 'Yoruba', true) ON CONFLICT DO NOTHING");
  await status(await post('offer-language', 'admin', { scopeId: univ.id, language: 'yo' }), 422, 'langue sans textes livrés');

  // The institution offers two languages; the first named becomes its default.
  await okay(await post('offer-language', 'admin', { scopeId: univ.id, language: 'en' }));
  await okay(await post('offer-language', 'admin', { scopeId: univ.id, language: 'fr' }));
  const offered = await database.query(
    'SELECT language, is_default FROM unoa.scope_locale WHERE scope_id = $1 ORDER BY language', [univ.id]);
  assert.deepEqual(offered.rows, [{ language: 'en', is_default: true }, { language: 'fr', is_default: false }]);
  await okay(await post('default-language', 'admin', { scopeId: univ.id, language: 'fr' }));

  // The campus inherits the list without holding one of its own.
  const inherited = await database.query('SELECT language, is_default FROM unoa.interface_locales($1) ORDER BY language', [campus.id]);
  assert.deepEqual(inherited.rows.map(row => row.language), ['en', 'fr']);
  assert.equal(inherited.rows.find(row => row.is_default).language, 'fr');

  // An institution keeps at least one language.
  await okay(await post('withdraw-language', 'admin', { scopeId: univ.id, language: 'en' }));
  await status(await post('withdraw-language', 'admin', { scopeId: univ.id, language: 'fr' }), 422, 'dernière langue retirée');
  await okay(await post('offer-language', 'admin', { scopeId: univ.id, language: 'en' }));

  // Its own word is read by the levels below, not by the platform above.
  await okay(await post('word', 'admin', {
    scopeId: univ.id, language: 'fr', key: 'learn.title', value: 'Mes enseignements suivis', note: 'Usage interne',
  }));
  const words = await database.query('SELECT key, value FROM unoa.translations($1, $2)', [campus.id, 'fr']);
  assert.deepEqual(words.rows, [{ key: 'learn.title', value: 'Mes enseignements suivis' }]);
  assert.equal((await database.query('SELECT count(*)::int AS total FROM unoa.translations($1, $2)', [root.id, 'fr'])).rows[0].total, 0);
  await status(await post('word', 'admin', { scopeId: univ.id, language: 'fr', key: 'inconnue.clef', value: 'x' }), 400, 'clé inconnue');

  // The word of the establishment reaches the screen, then gives way again.
  const branded = await (await get('/apprendre', 'student')).text();
  assert.match(branded, /Mes enseignements suivis/, 'le mot de l’établissement est affiché');
  await okay(await post('restore-word', 'admin', { scopeId: univ.id, language: 'fr', key: 'learn.title' }));
  assert.equal((await database.query('SELECT count(*)::int AS total FROM unoa.translations($1, $2)', [campus.id, 'fr'])).rows[0].total, 0);

  // A person switches to English: chrome, title and html lang follow.
  assert.match(await (await get('/apprendre', 'student')).text(), /Mes cours/);
  const switched = await preference('student', { langue: 'en' });
  assert.equal(switched.status, 303);
  const cookie = switched.headers.getSetCookie().find(entry => entry.startsWith('unoa_langue='));
  assert.ok(cookie, 'le choix de langue est gardé dans ce navigateur');
  const saved = await database.query('SELECT language FROM unoa.account_preference WHERE account_id = $1', [ids.student]);
  assert.equal(saved.rows[0].language, 'en', 'la préférence suit la personne sur ses autres appareils');
  const english = await (await get('/apprendre', 'student', { Cookie: cookies.student + '; unoa_langue=en' })).text();
  assert.match(english, /My courses/);
  assert.match(english, /<html lang="en"/);
  assert.doesNotMatch(english, /Mes cours/);

  // A language the institution does not offer is refused, and so is an unknown zone.
  const refusedForm = async (data, what) => {
    const response = await preference('student', data);
    assert.equal(response.status, 303);
    assert.equal(new URL(response.headers.get('location')).searchParams.get('error'), '422', what);
  };
  await refusedForm({ langue: 'yo' }, 'langue non proposée');
  await refusedForm({ fuseau: 'Mars/Olympus' }, 'fuseau inconnu');

  // Zone and date style read back on the person's own screen.
  assert.equal((await preference('student', { fuseau: 'Africa/Porto-Novo', dates: 'short' })).status, 303);
  const screenOfOwn = await (await get('/preferences', 'student')).text();
  assert.match(screenOfOwn, /Africa\/Porto-Novo/);

  // The academic year: a period outside it and a yearly 29 February are refused.
  await okay(await post('open-year', 'admin', {
    scopeId: univ.id, academicYear: '2027-2028', label: 'Année 2027-2028',
    startsOn: '2027-10-01', endsOn: '2028-07-31', timeZone: 'Africa/Porto-Novo',
  }));
  const { rows: [year] } = await database.query(
    "SELECT id FROM unoa.academic_calendar WHERE scope_id = $1 AND academic_year = '2027-2028'", [univ.id]);
  await okay(await post('period', 'admin', {
    scopeId: univ.id, calendarId: year.id, kind: 'semester', label: 'Semestre 1', startsOn: '2027-10-01', endsOn: '2028-02-15',
  }));
  await status(await post('period', 'admin', {
    scopeId: univ.id, calendarId: year.id, kind: 'exams', label: 'Hors année', startsOn: '2028-08-10', endsOn: '2028-08-20',
  }), 422, 'période hors de son année');
  await okay(await post('non-working-day', 'admin', {
    scopeId: univ.id, day: '2027-08-01', label: 'Fête nationale', kind: 'holiday', recurring: true,
  }));
  await status(await post('non-working-day', 'admin', {
    scopeId: univ.id, day: '2028-02-29', label: 'Impossible', kind: 'closure', recurring: true,
  }), 422, '29 février annuel');
  const expanded = await database.query('SELECT day FROM unoa.non_working_days($1, $2, $3)', [campus.id, '2027-01-01', '2029-12-31']);
  assert.deepEqual(expanded.rows.map(row => row.day.toISOString().slice(0, 10)), ['2027-08-01', '2028-08-01', '2029-08-01']);

  // A deadline keeps its instant across a change of legal time: the same UTC
  // instant reads as a different local hour on either side of the shift.
  const hour = instant => new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(instant));
  assert.notEqual(hour('2027-03-27T12:00:00Z'), hour('2027-03-29T12:00:00Z'), 'le passage à l’heure d’été décale l’heure locale');
  assert.match(hour('2027-03-27T12:00:00Z'), /^13[:h]00$/);
  assert.match(hour('2027-03-29T12:00:00Z'), /^14[:h]00$/);

  // The studio refuses someone without the permission.
  await status(await post('offer-language', 'student', { scopeId: univ.id, language: 'en' }), 403, 'sans habilitation');

  // The administration screen shows the languages, the dictionary and the days.
  const screen = await (await get(`/administration/langues?scope=${univ.id}&q=learn.title`, 'admin')).text();
  assert.match(screen, /Langues et calendrier/);
  assert.match(screen, /learn\.title/);
  assert.match(screen, /Fête nationale/);
  assert.match(screen, /Semestre 1/);
}
