import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { events } from '../src/messages.ts';
import { fr } from '../src/strings/fr.ts';
import { en } from '../src/strings/en.ts';

// REQ-I18N-010: a screen reads its words from the catalogue and shows the
// translation, never the key. A key is shaped like the codes the platform
// stores (event codes, permissions), so a key that collides with one of them
// makes a stored code look translated — and a screen that prints such a code
// would pass unnoticed. The two namespaces must therefore stay disjoint.
const stored = new Set(events.map(item => item.code));
const migrations = new URL('../../db/migrations/', import.meta.url);
for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql'))) {
  const sql = readFileSync(new URL(file, migrations), 'utf8');
  for (const block of sql.match(/INSERT INTO unoa\.(permission|notification_event)[^;]*;/gs) ?? []) {
    for (const [, code] of block.matchAll(/\('([a-z0-9_.]+)'/g)) stored.add(code);
  }
}

test('Aucune clé du catalogue ne porte le nom d’un code stocké', () => {
  const clashes = Object.keys(fr).filter(key => stored.has(key));
  assert.deepEqual(clashes, [], 'Clés en collision avec un code d’événement ou de permission');
});

test('Les deux catalogues portent exactement les mêmes clés', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
  assert.deepEqual(Object.entries(fr).filter(([, value]) => !String(value).trim()).map(([key]) => key), []);
  assert.deepEqual(Object.entries(en).filter(([, value]) => !String(value).trim()).map(([key]) => key), []);
});
