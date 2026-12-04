import 'server-only';
import { openAccounts, type OpenAccount } from './accounts';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { cookieName, iamSettings } from './settings';
import { database, sessionAccount } from './sessions';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export interface NavItem { href: string; label: string; icon: string }
export interface NavGroup { id: string; label: string; items: NavItem[] }
// Before translation, a menu entry carries the key of its label.
interface NavEntry { href: string; key: Key; icon: string }

// Menus follow the permissions held by the session; a hidden route stays
// protected on the server (TDR §18).
const administration: [string, NavEntry][] = [
  ['iam.read', { href: '/administration/acces', key: 'admin.nav.acces', icon: 'key' }],
  ['org.read', { href: '/administration/structures', key: 'admin.nav.structures', icon: 'landmark' }],
  ['catalog.read', { href: '/administration/catalogue', key: 'admin.nav.catalogue', icon: 'book' }],
  ['lms.read', { href: '/administration/cours', key: 'admin.nav.cours', icon: 'studio' }],
  ['adm.read', { href: '/administration/admissions', key: 'admin.nav.admissions', icon: 'inbox' }],
  ['not.read', { href: '/administration/notifications', key: 'admin.nav.notifications', icon: 'bell' }],
  ['sis.read', { href: '/administration/scolarite', key: 'admin.nav.scolarite', icon: 'cap' }],
  ['tea.read', { href: '/administration/enseignants', key: 'admin.nav.enseignants', icon: 'user' }],
  ['grd.read', { href: '/administration/notes', key: 'admin.nav.notes', icon: 'file' }],
  ['exn.read', { href: '/administration/examens-nationaux', key: 'admin.nav.examens_nationaux', icon: 'landmark' }],
  ['fin.read', { href: '/administration/finances', key: 'admin.nav.finances', icon: 'sliders' }],
  ['cred.read', { href: '/administration/documents', key: 'admin.nav.documents', icon: 'file' }],
  ['short.read', { href: '/administration/formations-courtes', key: 'admin.nav.formations_courtes', icon: 'cap' }],
  ['thesis.read', { href: '/administration/memoires', key: 'admin.nav.memoires', icon: 'book' }],
  ['phd.read', { href: '/administration/doctorat', key: 'admin.nav.doctorat', icon: 'cap' }],
  ['stg.read', { href: '/administration/stages', key: 'admin.nav.stages', icon: 'file' }],
  ['ent.read', { href: '/administration/entreprises', key: 'admin.nav.entreprises', icon: 'landmark' }],
  ['catalog.write', { href: '/carriere/referentiel', key: 'admin.nav.referentiel', icon: 'key' }],
  ['b2b.read', { href: '/administration/partenariats', key: 'admin.nav.partenariats', icon: 'landmark' }],
  ['gov.read', { href: '/administration/gouvernance', key: 'admin.nav.gouvernance', icon: 'landmark' }],
  ['site.read', { href: '/administration/site', key: 'admin.nav.site', icon: 'globe' }],
  ['territory.read', { href: '/administration/territoires', key: 'admin.nav.territoires', icon: 'map' }],
  ['config.read', { href: '/administration/parametres', key: 'admin.nav.parametres', icon: 'sliders' }],
  ['i18n.read', { href: '/administration/langues', key: 'admin.nav.langues', icon: 'globe' }],
];

// Short description of each studio, shown on the administration overview.
export const studioDescriptions: Record<string, Key> = Object.fromEntries(
  administration.map(([, item]) => [item.href, item.key.replace('admin.nav.', 'admin.studio.') as Key]),
);

// Creation shortcuts by level (owner's hierarchy): shown only where the
// person may create the object (same rule as the creation assistants).
const creations: { kind: string; key: Key; check: string }[] = [
  { kind: 'pays', key: 'create.country', check: "kind.nature = 'platform' AND unoa.may_create($1, 'territory.write', scope.id, 'territory')" },
  { kind: 'etablissement', key: 'create.institution', check: "kind.nature IN ('territory', 'jurisdiction') AND unoa.may_create($1, 'territory.write', scope.id, 'institution')" },
  { kind: 'campus', key: 'create.campus', check: "kind.nature = 'institution' AND unoa.may_create($1, 'territory.write', scope.id, 'centre')" },
  { kind: 'faculte', key: 'create.faculty', check: "kind.nature IN ('institution', 'centre') AND unoa.may_create($1, 'org.write', scope.id, 'faculty')" },
  { kind: 'departement', key: 'create.department', check: "kind.nature = 'academic_unit' AND unoa.may_create($1, 'org.write', scope.id, 'department')" },
  { kind: 'filiere', key: 'create.field', check: "kind.nature = 'academic_unit' AND unoa.may_create($1, 'catalog.write', scope.id, 'catalog')" },
  { kind: 'formation', key: 'create.program', check: "kind.nature = 'academic_unit' AND unoa.may_create($1, 'catalog.write', scope.id, 'catalog')" },
  { kind: 'matiere', key: 'create.subject', check: "kind.nature = 'academic_unit' AND unoa.may_create($1, 'catalog.write', scope.id, 'catalog')" },
  { kind: 'responsable', key: 'create.person', check: "unoa.holds_here($1, 'iam.assign', scope.id)" },
];

// What each role creates in the hierarchy (a person holding several roles
// sees the union); custom roles fall back to their permissions.
const roleCreations: Record<string, string[]> = {
  platform_admin: ['pays', 'responsable'], territory_manager: ['pays', 'etablissement', 'campus'],
  country_admin: ['etablissement', 'responsable'],
  institution_admin: ['faculte', 'campus', 'responsable'], dean: ['departement', 'responsable'],
  department_head: ['filiere', 'formation', 'matiere', 'responsable'], academic_manager: ['faculte', 'departement', 'filiere', 'formation', 'matiere'],
  program_manager: ['formation', 'matiere'],
};

export async function allowedCreations(actor: string) {
  const settings = iamSettings();
  if (!settings) return [];
  const store = database(settings);
  const [{ rows }, { rows: roles }] = await Promise.all([
    store.query<Record<string, boolean>>(`SELECT ${creations.map(item =>
      `EXISTS (SELECT 1 FROM unoa.scope JOIN unoa.scope_type AS kind ON kind.code = scope.type_code WHERE ${item.check}) AS "${item.kind}"`).join(', ')}`, [actor]),
    store.query<{ role_code: string }>('SELECT DISTINCT role_code FROM unoa.iam_account($1, $1) WHERE revoked_at IS NULL AND (effective_until IS NULL OR effective_until > now())', [actor]),
  ]);
  const custom = roles.some(role => !(role.role_code in roleCreations));
  const expected = new Set(roles.flatMap(role => roleCreations[role.role_code] ?? []));
  // The naming entry says whom the person names next (head of the level below).
  const naming = ([['platform_admin', 'create.name_country_admin'], ['country_admin', 'create.name_rector'], ['institution_admin', 'create.name_dean'],
    ['dean', 'create.name_head'], ['department_head', 'create.name_teacher']] as const).find(([code]) => roles.some(role => role.role_code === code))?.[1];
  return creations.filter(item => rows[0]?.[item.kind] && (custom || expected.has(item.kind)))
    .map(item => item.kind === 'responsable' && naming ? { ...item, key: naming as Key } : item);
}

// Sidebar sections, each folded under its heading (TDR §19: menus follow permissions).
const sections: { key: Key; icon: string; hrefs: string[] }[] = [
  { key: 'nav.group.organisation', icon: 'map', hrefs: ['/administration/territoires', '/administration/structures', '/administration/gouvernance', '/administration/site'] },
  { key: 'nav.group.programs', icon: 'book', hrefs: ['/administration/catalogue', '/administration/cours', '/administration/enseignants', '/administration/formations-courtes', '/administration/memoires', '/administration/doctorat', '/carriere/referentiel'] },
  { key: 'nav.group.internships', icon: 'landmark', hrefs: ['/administration/stages', '/administration/entreprises', '/administration/partenariats'] },
  { key: 'nav.group.students', icon: 'cap', hrefs: ['/administration/admissions', '/administration/scolarite', '/administration/notes', '/administration/examens-nationaux', '/administration/documents', '/administration/finances'] },
  { key: 'nav.group.users', icon: 'key', hrefs: ['/administration/acces'] },
  { key: 'nav.group.settings', icon: 'sliders', hrefs: ['/administration/notifications', '/administration/parametres', '/administration/langues'] },
];

interface EntryGroup { key: Key; items: NavEntry[] }

export const navigation = cache(async () => {
  const groups: EntryGroup[] = [{
    key: 'nav.public',
    items: [
      { href: '/', key: 'nav.home', icon: 'home' },
      { href: '/formations', key: 'nav.programs', icon: 'cap' },
      { href: '/formations-courtes', key: 'nav.short_programs', icon: 'cap' },
      { href: '/structures', key: 'nav.structures', icon: 'landmark' },
      { href: '/decisions', key: 'nav.decisions', icon: 'file' },
      { href: '/examens-nationaux', key: 'nav.national_exams', icon: 'landmark' },
      { href: '/memoires', key: 'nav.published_theses', icon: 'book' },
      { href: '/offres', key: 'nav.offers', icon: 'file' },
      { href: '/entreprises', key: 'nav.companies', icon: 'landmark' },
      { href: '/forums', key: 'nav.forums', icon: 'user' },
      { href: '/verifier', key: 'nav.verify', icon: 'key' },
    ],
  }];
  const settings = iamSettings();
  let signedIn = false;
  let accounts: OpenAccount[] = [];
  if (settings) {
    const jar = await cookies();
    const token = jar.get(cookieName(settings, 'session'))?.value;
    const actor = await sessionAccount(settings, token).catch(() => null);
    if (actor) accounts = await openAccounts(settings, jar.get(cookieName(settings, 'accounts'))?.value, token).catch(() => []);
    if (actor) {
      signedIn = true;
      const { rows } = await database(settings).query<{ permissions: string[] }>(
        'SELECT unoa.account_permissions($1) AS permissions', [actor],
      ).catch(() => ({ rows: [{ permissions: [] as string[] }] }));
      const held = new Set(rows[0]?.permissions ?? []);
      const spaces = new Set(await database(settings).query<{ spaces: string[] }>('SELECT unoa.account_spaces($1) AS spaces', [actor])
        .then(result => result.rows[0]?.spaces ?? []).catch(() => [] as string[]));
      const staff = held.size > 0;
      const personal: [boolean, NavEntry][] = [
        [true, { href: '/espace', key: 'nav.my_space', icon: 'user' }],
        [spaces.has('learning') || spaces.has('teaching'), { href: '/apprendre', key: spaces.has('teaching') && !spaces.has('learning') ? 'nav.my_courses_sessions' : 'nav.my_courses', icon: 'play' }],
        [spaces.has('learning') || spaces.has('student') || spaces.has('teaching'), { href: '/calendrier', key: 'nav.my_calendar', icon: 'map' }],
        [spaces.has('learning'), { href: '/evaluations', key: 'nav.my_assessments', icon: 'file' }],
        [spaces.has('learning') || spaces.has('student'), { href: '/resultats', key: 'nav.my_results', icon: 'cap' }],
        [spaces.has('teaching') || (!staff && !spaces.has('learning')), { href: '/enseignement', key: spaces.has('teaching') ? 'nav.teaching_studio' : 'nav.become_teacher', icon: 'studio' }],
        [spaces.has('admission') || (!staff && !spaces.has('learning') && !spaces.has('teaching')), { href: '/candidature', key: 'nav.my_applications', icon: 'file' }],
        [spaces.has('student'), { href: '/etudiant', key: 'nav.my_student_file', icon: 'user' }],
        [spaces.has('finance'), { href: '/finances', key: 'nav.my_finances', icon: 'sliders' }],
        [spaces.has('documents'), { href: '/documents', key: 'nav.my_documents', icon: 'file' }],
        [spaces.has('short'), { href: '/formations-courtes/mes', key: 'nav.my_short_programs', icon: 'cap' }],
        [spaces.has('external'), { href: '/examens-nationaux/suivi', key: 'nav.national_exams', icon: 'landmark' }],
        [spaces.has('thesis') || spaces.has('student'), { href: '/memoires/mes', key: 'nav.my_thesis', icon: 'book' }],
        [spaces.has('doctorate') || spaces.has('student'), { href: '/doctorat', key: 'nav.my_doctorate', icon: 'cap' }],
        [spaces.has('internship') || spaces.has('student'), { href: '/stages', key: 'nav.my_internships', icon: 'file' }],
        [spaces.has('company'), { href: '/entreprise', key: 'nav.my_company', icon: 'landmark' }],
        [spaces.has('company'), { href: '/entreprise/recrutement', key: 'nav.recruitment', icon: 'user' }],
        [spaces.has('company'), { href: '/entreprise/partenariats', key: 'nav.partnerships', icon: 'file' }],
        [spaces.has('partnership'), { href: '/partenariats/mes', key: 'nav.my_partnerships', icon: 'file' }],
        [spaces.has('career') || spaces.has('student') || spaces.has('learning') || !staff, { href: '/carriere', key: 'nav.my_career', icon: 'cap' }],
        [spaces.has('councils'), { href: '/conseils', key: 'nav.my_councils', icon: 'landmark' }],
        [true, { href: '/preferences', key: 'nav.preferences', icon: 'sliders' }],
      ];
      groups.push({ key: 'nav.my_space', items: personal.filter(([shown]) => shown).map(([, item]) => item) });
      const admin = administration.filter(([permission]) => held.has(permission)).map(([, item]) => item);
      if (admin.length) {
        groups.push({ key: 'nav.dashboard', items: [
          { href: '/administration', key: 'nav.overview', icon: 'grid' }, { href: '/administration/guide', key: 'nav.who_does_what', icon: 'book' }] });
        const create = await allowedCreations(actor).catch(() => []);
        if (create.length) groups.push({ key: 'nav.create', items: create.map(item => ({ href: '/administration/creer?quoi=' + item.kind, key: item.key, icon: 'studio' })) });
        for (const section of sections) {
          const items = section.hrefs.map(href => admin.find(item => item.href === href)).filter((item): item is NavEntry => !!item);
          if (items.length) groups.push({ key: section.key, items });
        }
      }
    }
  }
  if (!signedIn) groups.push({ key: 'nav.account', items: [
    { href: '/connexion', key: 'nav.sign_in', icon: 'user' }, { href: '/inscription', key: 'nav.sign_up', icon: 'file' }] });
  // The menu is built from permissions, then said in the reader's language.
  const { t } = await speak();
  const said: NavGroup[] = groups.map(group => ({
    id: group.key, label: t(group.key),
    items: group.items.map(item => ({ href: item.href, label: t(item.key), icon: item.icon })),
  }));
  return { groups: said, signedIn, accounts };
});
