import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { navigation, studioDescriptions } from '@/lib/iam/navigation';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { database, sessionAccount } from '@/lib/iam/sessions';
import { levelLabels, roleGuide, setupProgress, setupSteps } from '@/lib/iam/guide';
import { ActionForm, Badge } from './forms';
import { developmentMode } from '@/lib/iam/local';
import { handoffs, myTasks } from '@/lib/iam/handoff';
import { allowedCreations } from '@/lib/iam/navigation';
import { HandoffPanel } from './handoff';
import { speak } from '@/lib/i18n/locale';
import { Crumbs } from '@/lib/i18n/ui';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('admin.title') };
}
export const dynamic = 'force-dynamic';

// Studios grouped by level: what the platform configures, what each
// institution configures, and teaching. Each studio checks its own rights.

export default async function Administration() {
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const [{ groups }, { t, tn }] = await Promise.all([navigation(), speak()]);
  const studios = new Map(groups.flatMap(group => group.items).filter(item => item.href.startsWith('/administration/') && !item.href.includes('?')).map(item => [item.href, item]));
  const { rows: [root] } = await database(settings).query<{ platform: boolean; country: boolean }>(
    `SELECT unoa.has_scope_permission($1, 'iam.read', id) AS platform, 'territory.write' = ANY(unoa.account_permissions($1)) AS country
     FROM unoa.scope WHERE parent_id IS NULL`, [actor]);
  const development = await developmentMode(settings).catch(() => false);
  const [relay, tasks, creations] = await Promise.all([handoffs(settings, actor), myTasks(settings, actor), allowedCreations(actor)]);
  const [progress, roles] = await Promise.all([root?.platform || root?.country ? setupProgress(settings) : Promise.resolve(null), roleGuide(settings)]);
  const roleLabel = new Map(roles.map(role => [role.code, role.label ?? role.code]));
  const { rows: mine } = await database(settings).query<{ role_label: string | null; role_code: string; scope_label: string }>(
    'SELECT role_label, role_code, scope_label FROM unoa.iam_account($1, $1) WHERE revoked_at IS NULL AND (effective_until IS NULL OR effective_until > now())', [actor]);
  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} trail={[{ href: '/espace', label: t('nav.my_space') }]} current={t('admin.title')} />
      <section className="studio-heading"><p className="eyebrow">{t('admin.console')}</p><h1>{t('admin.title')}</h1>
        <p>{t('admin.your_roles', { roles: mine.length ? mine.map(item => `${item.role_label ?? item.role_code} (${item.scope_label})`).join(' · ') : t('admin.no_role') })}
          {' '}<a href="/administration/guide">{t('admin.who')}</a></p></section>
      <HandoffPanel items={relay} tasks={tasks} />
      {creations.length > 0 && (
        <section className="studio-panel" aria-labelledby="creer">
          <h2 id="creer">{t('admin.can_create')}</h2>
          <p className="studio-actions">{creations.map(item => <a key={item.kind} className="action" href={'/administration/creer?quoi=' + item.kind}>
            {item.kind === 'responsable' ? t(item.key) : t('admin.create_x', { what: t(item.key).toLocaleLowerCase() })}</a>)}</p>
        </section>
      )}
      {root?.platform && (
        <section className="studio-panel" aria-labelledby="developpement">
          <h2 id="developpement">{t('admin.dev_mode')}</h2>
          <p>{development ? t('admin.dev_on') : t('admin.dev_off')}</p>
          <ActionForm inline action="/api/v1/iam/development-mode" back="/administration" hidden={{ enabled: development ? 'false' : 'true' }}
            submit={development ? t('admin.dev_disable') : t('admin.dev_enable')} />
        </section>
      )}
      {studios.size === 0 && <p className="card-note">{t('admin.no_admin_role')}</p>}

      {progress && (
        <section className="studio-panel" aria-labelledby="mise-en-route">
          <h2 id="mise-en-route">{t('admin.setup')}</h2>
          <p><strong>{t('admin.hierarchy')}</strong> {t('admin.hierarchy_path')}</p>
          <p className="studio-help">{t('admin.order_hint')}</p>
          <ol className="setup-steps">
            {setupSteps.map(step => {
              const count = progress[step.key];
              return (
                <li key={step.key}>
                  <div>
                    <strong><a href={step.href}>{t(step.title)}</a></strong> <Badge tone={step.level === 'platform' ? 'info' : 'muted'}>{t(levelLabels[step.level])}</Badge>
                    {count !== undefined && (count > 0 ? <Badge tone="ok">{tn('admin.done', count)}</Badge> : <Badge tone="warn">{t('admin.todo')}</Badge>)}
                    <p className="muted">{t(step.detail)}</p>
                    <p className="muted">{t('admin.by', { roles: step.roles.map(code => roleLabel.get(code) ?? code).join(', ') })}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {(() => {
        const available = [...studios.values()].filter(item => item.href !== '/administration/guide');
        if (!available.length) return null;
        return (
          <section aria-labelledby="outils">
            <h2 id="outils">{t('admin.your_tools')}</h2>
            <ul className="admin-grid">
              {available.map(item => <li key={item!.href}><a href={item!.href}><strong>{item!.label}</strong><span className="muted">{t(studioDescriptions[item!.href])}</span></a></li>)}
            </ul>
          </section>
        );
      })()}
    </main>
  );
}
