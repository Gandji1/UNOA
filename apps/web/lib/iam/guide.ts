import 'server-only';
import type { IamSettings } from './settings';
import { database } from './sessions';
import type { Key } from '@unoa/domain/i18n';

// Setup path and "who does what": the order in which a platform is configured,
// the studio for each step and the role template that performs it.

export type Level = 'platform' | 'territory' | 'institution' | 'unit';
export const levelLabels: Record<Level, Key> = { platform: 'scope.level.platform', territory: 'scope.level.territory', institution: 'scope.level.institution', unit: 'guide.level.unit' };
export interface SetupStep { key: string; title: Key; detail: Key; href: string; roles: string[]; level: Level }

// Owner's hierarchy: super-administrator → country administrator →
// institution (campus) administrator → dean / head of department → teachers.
export const setupSteps: SetupStep[] = [
  { key: 'countries', title: 'guide.step.countries', href: '/administration/territoires', level: 'platform',
    detail: 'guide.detail.countries',
    roles: ['platform_admin', 'territory_manager'] },
  { key: 'country_admins', title: 'guide.step.country_admins', href: '/administration/acces', level: 'platform',
    detail: 'guide.detail.country_admins', roles: ['platform_admin'] },
  { key: 'territories', title: 'guide.step.territories', href: '/administration/territoires', level: 'territory',
    detail: 'guide.detail.territories',
    roles: ['country_admin'] },
  { key: 'site', title: 'guide.step.site', href: '/administration/site', level: 'institution',
    detail: 'guide.detail.site', roles: ['institution_admin', 'site_editor'] },
  { key: 'units', title: 'guide.step.units', href: '/administration/structures', level: 'institution',
    detail: 'guide.detail.units',
    roles: ['institution_admin', 'dean'] },
  { key: 'catalogue', title: 'guide.step.catalogue', href: '/administration/catalogue', level: 'unit',
    detail: 'guide.detail.catalogue',
    roles: ['department_head', 'dean', 'academic_manager', 'program_manager'] },
  { key: 'courses', title: 'guide.step.courses', href: '/administration/cours', level: 'unit',
    detail: 'guide.detail.courses',
    roles: ['teacher', 'department_head', 'pedagogical_reviewer'] },
  { key: 'admissions', title: 'guide.step.admissions', href: '/administration/admissions', level: 'institution',
    detail: 'guide.detail.admissions', roles: ['admissions_officer', 'admissions_jury', 'appeals_committee'] },
  { key: 'students', title: 'guide.step.students', href: '/administration/scolarite', level: 'institution',
    detail: 'guide.detail.students', roles: ['registrar', 'registrar_validator'] },
];

export async function setupProgress(settings: IamSettings) {
  const { rows } = await database(settings).query<Record<string, number>>(`
    SELECT
      (SELECT count(*)::int FROM unoa.scope JOIN unoa.scope_type AS kind ON kind.code = scope.type_code WHERE kind.nature = 'territory') AS countries,
      (SELECT count(*)::int FROM unoa.scope JOIN unoa.scope_type AS kind ON kind.code = scope.type_code WHERE kind.nature = 'institution') AS territories,
      (SELECT count(*)::int FROM unoa.site WHERE online) AS site,
      (SELECT count(*)::int FROM unoa.org_unit) AS units,
      (SELECT count(*)::int FROM unoa.program_version WHERE state = 'published') AS catalogue,
      (SELECT count(*)::int FROM unoa.course_version WHERE state = 'published') AS courses,
      (SELECT count(*)::int FROM unoa.admission_round WHERE state = 'open') AS admissions,
      (SELECT count(*)::int FROM unoa.cohort) AS students
  `);
  return rows[0];
}

export async function roleGuide(settings: IamSettings) {
  const { rows } = await database(settings).query<{ code: string; label: string | null; description: string | null; level: string; permissions: string[] }>(`
    SELECT role.code, role.label, role.description, role.level,
      coalesce(array_agg(permission.label ORDER BY permission.module, permission.code) FILTER (WHERE permission.code IS NOT NULL), '{}') AS permissions
    FROM unoa.access_role AS role LEFT JOIN unoa.role_permission AS item ON item.role_code = role.code
    LEFT JOIN unoa.permission ON permission.code = item.permission_code
    WHERE role.archived_at IS NULL GROUP BY role.code ORDER BY role.ordinal, role.label
  `);
  return rows;
}
