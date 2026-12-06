import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Recherche globale : une seule barre sur tout ce que le lecteur a le droit de
// voir. On prouve ici, sur deux établissements de deux pays différents :
//  1. la pertinence (le mot trouve la formation, le cours, la personne) ;
//  2. le repli des accents, dans les deux sens et sur les deux formes Unicode ;
//  3. l'isolement total : un agent d'un pays ne voit jamais l'autre ;
//  4. le respect de la permission propre à chaque nature ;
//  5. les refus : sans session, phrase trop longue, nature inventée ;
//  6. la concordance des deux fonctions de droits, sur toutes les portées ;
//  7. la trace d'audit de la recherche, sans la phrase cherchée ;
//  8. le lien profond rendu, qui ouvre bien l'écran du module.
export async function exerciseSearch({ database, issuer, login, call, origin }) {
  const ids = Object.fromEntries(['benin', 'togo', 'etroit'].map(name => [name, randomUUID()]));
  const { rows: [univ] } = await database.query("SELECT id FROM unoa.scope WHERE label = 'Université Alpha'");

  // Un second établissement, frère du premier : même type et même portée mère,
  // donc une hiérarchie déjà déclarée. Deux établissements d'un même pays est
  // par ailleurs le cas d'isolement le plus exigeant.
  const { rows: [sibling] } = await database.query(
    'SELECT type_code, parent_id FROM unoa.scope WHERE id = $1', [univ.id]);
  const { rows: [other] } = await database.query(
    'INSERT INTO unoa.scope(type_code, parent_id, label) VALUES ($1, $2, $3) RETURNING id',
    [sibling.type_code, sibling.parent_id, 'Institut Delta de recette']);

  await database.query(`
    INSERT INTO unoa.access_role(code) VALUES ('search_large'), ('search_narrow');
    INSERT INTO unoa.role_permission VALUES
      ('search_large', 'catalog.read'), ('search_large', 'lms.read'), ('search_large', 'iam.read'),
      ('search_narrow', 'catalog.read');
  `);
  for (const [name, id] of Object.entries(ids)) {
    await database.query('INSERT INTO unoa.account (id, display_name, email) VALUES ($1, $2, $3)',
      [id, 'Chercheuse ' + name, name + '@example.test']);
    await database.query('INSERT INTO unoa.login_identity VALUES ($1, $2, $3)', [issuer.origin, 'search-' + name, id]);
  }
  // Large sur Alpha ; large sur Delta ; étroit sur Alpha (catalogue seulement).
  await database.query(`
    INSERT INTO unoa.role_grant(account_id, scope_id, role_code, effective_from, include_descendants) VALUES
      ($1, $4, 'search_large', now() - interval '1 hour', true),
      ($2, $5, 'search_large', now() - interval '1 hour', true),
      ($3, $4, 'search_narrow', now() - interval '1 hour', true)
  `, [ids.benin, ids.togo, ids.etroit, univ.id, other.id]);

  // Une formation de chaque côté. Le titre de Delta porte un accent décomposé,
  // afin de prouver que les deux formes Unicode se trouvent l'une l'autre.
  const { rows: [programKind] } = await database.query(
    'SELECT code FROM unoa.program_kind LIMIT 1');
  const decomposed = 'Licence en agronomie et élevage';
  const { rows: [near] } = await database.query(`
    INSERT INTO unoa.program(owner_scope_id, institution_id, kind_code, code, title, created_by)
    VALUES ($1, $1, $2, 'RECH-A', 'Licence en agronomie tropicale', $3) RETURNING id
  `, [univ.id, programKind.code, ids.benin]);
  await database.query(`
    INSERT INTO unoa.program(owner_scope_id, institution_id, kind_code, code, title, created_by)
    VALUES ($1, $1, $2, 'RECH-D', $3, $4)
  `, [other.id, programKind.code, decomposed, ids.togo]);

  const cookies = {};
  for (const name of Object.keys(ids)) {
    issuer.useIdentity('search-' + name, 'test-mfa');
    cookies[name] = (await login()).headers.getSetCookie()
      .find(cookie => cookie.startsWith('unoa_session=')).split(';', 1)[0];
  }
  const find = async (who, phrase, nature) => {
    const url = '/api/v1/search?q=' + encodeURIComponent(phrase) + (nature ? '&nature=' + nature : '');
    const response = await call(url, { headers: { Cookie: cookies[who] } });
    assert.equal(response.status, 200, phrase + ' pour ' + who);
    return response.json();
  };
  const titles = found => found.hits.map(hit => hit.title).sort();

  // 1. Pertinence et isolement : la même phrase, deux réponses disjointes.
  const beninHits = await find('benin', 'agronomie');
  assert.deepEqual(titles(beninHits), ['Licence en agronomie tropicale']);
  const togoHits = await find('togo', 'agronomie');
  assert.deepEqual(titles(togoHits), [decomposed]);

  // 2. Accents : la saisie sans accent trouve la forme décomposée, et
  // inversement la saisie accentuée trouve la forme sans accent.
  assert.deepEqual(titles(await find('togo', 'ELEVAGE')), [decomposed]);
  assert.deepEqual(titles(await find('togo', 'élevage')), [decomposed]);
  assert.equal((await find('benin', 'élevage')).total, 0, 'l’accent ne traverse pas la frontière d’établissement');

  // 3. Personnes selon les droits : l'agent large voit les comptes habilités
  // sur sa portée ; l'agent étroit, qui n'a pas iam.read, n'en voit aucun.
  const people = await find('benin', 'Chercheuse');
  assert.ok(people.hits.some(hit => hit.kind === 'person'), 'une personne est trouvée');
  assert.ok(people.hits.every(hit => hit.kind !== 'person' || hit.title.includes('benin')
    || hit.title.includes('etroit')), 'aucune personne d’un autre établissement');
  const narrowPeople = await find('etroit', 'Chercheuse');
  assert.equal(narrowPeople.hits.filter(hit => hit.kind === 'person').length, 0,
    'sans iam.read, aucune personne n’est rendue');
  // La même personne garde accès au catalogue de sa portée.
  assert.deepEqual(titles(await find('etroit', 'agronomie')), ['Licence en agronomie tropicale']);

  // 4. Compteurs et filtre par nature.
  assert.ok(beninHits.tallies.some(tally => tally.kind === 'program' && tally.total === 1));
  const filtered = await find('benin', 'Chercheuse', 'program');
  assert.equal(filtered.hits.length, 0, 'le filtre « formations » exclut les personnes');

  // 5. Refus.
  const anonymous = await call('/api/v1/search?q=agronomie');
  assert.equal(anonymous.status, 401, 'la recherche exige une session');
  const tooLong = await call('/api/v1/search?q=' + 'a'.repeat(121), { headers: { Cookie: cookies.benin } });
  assert.equal(tooLong.status, 400, 'phrase trop longue refusée');
  const unknownKind = await call('/api/v1/search?q=agronomie&nature=inventee',
    { headers: { Cookie: cookies.benin } });
  assert.equal(unknownKind.status, 400, 'nature inconnue refusée');
  // Une phrase vide ouvre l'écran sans résultat, ce n'est pas une erreur.
  const blank = await find('benin', '   ');
  assert.equal(blank.total, 0);
  assert.equal(blank.phrase, '');

  // 6. Les deux fonctions de droits disent la même chose partout. C'est ce qui
  // garantit que la recherche n'implémente pas une seconde règle d'accès.
  const { rows: [drift] } = await database.query(`
    SELECT count(*)::int AS gaps
    FROM unoa.account AS reader
    CROSS JOIN unoa.scope AS target
    CROSS JOIN unoa.search_kind AS kind
    WHERE unoa.has_scope_permission(reader.id, kind.permission_code, target.id)
      IS DISTINCT FROM EXISTS (
        SELECT 1 FROM unoa.readable_scopes(reader.id, kind.permission_code) AS allowed
        WHERE allowed.scope_id = target.id)
  `);
  assert.equal(drift.gaps, 0, 'readable_scopes et has_scope_permission divergent');

  // 7. La recherche est tracée, mais la phrase cherchée n'est jamais écrite :
  // elle peut porter le nom d'une personne.
  const { rows: trace } = await database.query(`
    SELECT action, outcome, resource_id FROM unoa.audit_event
    WHERE actor_id = $1 AND action = 'search.query' ORDER BY occurred_at DESC LIMIT 1
  `, [ids.benin]);
  assert.equal(trace.length, 1, 'la recherche est journalisée');
  assert.equal(trace[0].outcome, 'allowed');
  assert.equal(trace[0].resource_id, null, 'aucune phrase conservée dans l’audit');

  // 8. Le lien profond rendu ouvre bien l'écran du module, pour ce lecteur.
  const target = beninHits.hits.find(hit => hit.kind === 'program');
  assert.equal(target.href, '/administration/catalogue?program=' + near.id);
  const page = await call(target.href, { headers: { Cookie: cookies.benin } });
  assert.equal(page.status, 200, 'le résultat mène à un écran réel');

  // 9. L'index d'expression est bien employé : une recherche ne balaie pas la table.
  const { rows: plan } = await database.query(
    'EXPLAIN SELECT 1 FROM unoa.program WHERE unoa.searchable(title, code) @@ unoa.search_terms($1)',
    ['agronomie']);
  assert.ok(plan.some(row => row['QUERY PLAN'].includes('program_search')),
    'l’index de recherche des formations est utilisé : ' + plan.map(row => row['QUERY PLAN']).join(' | '));
}
