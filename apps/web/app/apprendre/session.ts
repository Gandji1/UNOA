import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import type { Key } from '@unoa/domain/i18n';

export async function learner() {
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  return { settings, actor };
}

export function refusedAs<T>(fallback: T) {
  return (error: unknown) => {
    if (error instanceof Problem) return fallback;
    throw error;
  };
}

export const roleLabels: Record<string, Key> = { learner: 'cpd.learner', teacher: 'staff.teacher', tutor: 'role.tutor' };
