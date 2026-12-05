import 'server-only';
import type { IamSettings } from './settings';
import { database } from './sessions';
import type { Key } from '@unoa/domain/i18n';

// Hand-over messages along the hierarchy: what the people one level below must
// do once they sign in, and what the signed-in person is expected to do.

export const roleTasks: Record<string, Key> = {
  platform_admin: 'iam.role_tasks.platform_admin',
  country_admin: 'iam.role_tasks.country_admin',
  institution_admin: 'iam.role_tasks.institution_admin',
  dean: 'iam.role_tasks.dean',
  department_head: 'iam.role_tasks.department_head',
  teacher: 'iam.role_tasks.teacher',
  academic_manager: 'iam.role_tasks.academic_manager',
  program_manager: 'iam.role_tasks.program_manager',
  pedagogical_reviewer: 'iam.role_tasks.pedagogical_reviewer',
  admissions_officer: 'iam.role_tasks.admissions_officer',
  admissions_jury: 'iam.role_tasks.admissions_jury',
  appeals_committee: 'iam.role_tasks.appeals_committee',
  registrar: 'iam.role_tasks.registrar',
  registrar_validator: 'iam.role_tasks.registrar_validator',
  site_editor: 'iam.role_tasks.site_editor',
  communication_manager: 'iam.role_tasks.communication_manager',
  hr_officer: 'iam.role_tasks.hr_officer',
  council_secretary: 'iam.role_tasks.council_secretary',
};

export interface Handoff { name: string; role: string; roleCode: string; scope: string; state: 'pending' | 'accepted' | 'expired' | 'revoked'; task: Key }

export async function handoffs(settings: IamSettings, actor: string): Promise<Handoff[]> {
  const { rows } = await database(settings).query<{ display_name: string; role_code: string; role_label: string | null; scope_label: string;
    accepted_at: Date | null; revoked_at: Date | null; expires_at: Date }>(`
    SELECT invitation.display_name, invitation.role_code, role.label AS role_label, scope.label AS scope_label,
      invitation.accepted_at, invitation.revoked_at, invitation.expires_at
    FROM unoa.invitation JOIN unoa.access_role AS role ON role.code = invitation.role_code JOIN unoa.scope ON scope.id = invitation.scope_id
    WHERE invitation.invited_by = $1 ORDER BY invitation.created_at DESC LIMIT 20
  `, [actor]);
  return rows.map(row => ({
    name: row.display_name, role: row.role_label ?? row.role_code, roleCode: row.role_code, scope: row.scope_label,
    state: row.accepted_at ? 'accepted' : row.revoked_at ? 'revoked' : new Date(row.expires_at) < new Date() ? 'expired' : 'pending',
    task: roleTasks[row.role_code] ?? 'iam.role_tasks.other',
  }));
}

export async function myTasks(settings: IamSettings, actor: string) {
  const { rows } = await database(settings).query<{ role_code: string; role_label: string | null; scope_label: string }>(
    'SELECT role_code, role_label, scope_label FROM unoa.iam_account($1, $1) WHERE revoked_at IS NULL AND (effective_until IS NULL OR effective_until > now())', [actor]);
  return rows.map(row => ({ role: row.role_label ?? row.role_code, scope: row.scope_label, task: roleTasks[row.role_code] as Key | undefined }))
    .filter(item => item.task);
}
