import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { accessOverview, accountDetails, adminContexts, auditTrail, roleCatalogue } from '@/lib/iam/admin';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import type { Key, Translator } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('acces.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/acces';
const api = '/api/v1/iam/';
const levelLabels: Record<string, Key> = {
  platform: 'scope.level.platform', territory: 'scope.level.territory',
  institution: 'scope.level.institution', unit: 'scope.level.unit',
};
const origins: Record<string, Key> = {
  bootstrap: 'acces.origin.bootstrap', invitation: 'acces.origin.invitation',
  registration: 'acces.origin.registration', provisioned: 'acces.origin.provisioned',
};
const invitationState = (item: { accepted_at: Date | null; revoked_at: Date | null; expires_at: Date }, t: Translator['t']) =>
  {
  return item.accepted_at ? <Badge tone="ok">{t('acces.invite.accepted')}</Badge>
    : item.revoked_at ? <Badge tone="muted">{t('acces.invite.revoked')}</Badge>
      : new Date(item.expires_at) < new Date() ? <Badge tone="muted">{t('acces.expired')}</Badge>
        : <Badge tone="info">{t('common.pending')}</Badge>;
};

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Access({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const denied = <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('acces.title')}</h1>{notice}
    <p>{t('common.item_denied')}</p><p><a href={path}>{t('common.go_back')}</a></p></section></main>;
  const crumbs = (...parts: [string, string?][]) => (
    <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <a href={path}>{t('acces.title')}</a>
      {parts.map(([label, href], index) => <span key={index}> › {href ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}</span>)}</nav>
  );
  const contexts = await adminContexts(settings, actor);

  // ---------------------------------------------------------------- roles
  if (field(search.vue) === 'roles') {
    const data = await roleCatalogue(settings, actor).catch(refused);
    if (!data) return denied;
    const modules = Array.from(new Set<string>(data.permissions.map(item => item.module ?? t('common.others'))));
    const editing = data.roles.find(item => item.code === field(search.role) && !item.system);
    const permissionsPicker = (selected: string[]) => modules.map(module => (
      <fieldset key={module} className="studio-wide"><legend>{module}</legend>
        {data.permissions.filter(item => (item.module ?? t('common.others')) === module).map(item => (
          <label key={item.code} className="check"><input type="checkbox" name="permissions" value={item.code} defaultChecked={selected.includes(item.code)} />
            {item.label ?? item.code} <code>{item.code}</code>{item.sensitive && <Badge tone="warn">sensible</Badge>}</label>
        ))}
      </fieldset>
    ));
    return (
      <main id="contenu" className="studio">
        {crumbs([t('acces.roles')])}
        <section className="studio-heading"><p className="eyebrow">{t('acces.identity')}</p><h1>{t('acces.roles_permissions')}</h1>
          <p>{t('acces.roles_help')}</p></section>
        {notice}
        <Panel title={t('common.roles')} id="roles">
          <Table label={t('common.roles')} head={[t('acces.role'), t('common.code'), t('common.permissions'), t('common.state'), '']}>
            {data.roles.map(item => (
              <tr key={item.code}><td>{item.label ?? item.code}{item.description && <p className="muted">{item.description}</p>}</td><td><code>{item.code}</code></td>
                <td>{item.system ? t('common.all_f') : item.permissions.join(', ')}</td>
                <td><Badge tone="info">{t(levelLabels[item.level]) ? t(levelLabels[item.level]) : item.level}</Badge>{' '}
                  {item.system ? <Badge tone="info">{t('acces.origin.bootstrap')}</Badge> : item.archived_at ? <Badge tone="muted">{t('common.archived')}</Badge> : <Badge tone="ok">{t('state.active_m')}</Badge>}</td>
                <td>{data.manage && !item.system && !item.archived_at && <>
                  <a href={`${path}?vue=roles&role=${item.code}#composer`}>{t('common.edit')}</a>{' '}
                  <ActionForm inline action={api + 'archive-role'} back={`${path}?vue=roles`} hidden={{ code: item.code }} submit={t('act.archive')} />
                </>}</td></tr>
            ))}
          </Table>
        </Panel>
        {data.manage && (
          <section className="studio-panel" id="composer" aria-labelledby="composer-titre">
            <h2 id="composer-titre">{editing ? (t('acces.edit_role') + ' ') + (editing.label ?? editing.code) : t('acces.compose_role')}</h2>
            <ActionForm action={api + 'roles'} back={`${path}?vue=roles`} submit={editing ? t('common.save') : t('acces.create_role')}>
              <label>{t('common.code')}<input name="code" required pattern="[a-z][a-z0-9_]{0,62}" defaultValue={editing?.code} readOnly={!!editing} /></label>
              <label>{t('common.label')}<input name="label" required maxLength={120} defaultValue={editing?.label ?? ''} /></label>
              <label>{t('common.level')}<select name="level" defaultValue={editing?.level ?? 'institution'}>
                <option value="platform">{t('scope.level.platform')}</option><option value="territory">{t('acces.level_territory')}</option>
                <option value="institution">{t('acces.level_institution')}</option><option value="unit">{t('acces.level_unit')}</option></select></label>
              <label className="studio-wide">{t('common.description')}<textarea name="description" maxLength={1000} defaultValue={editing?.description ?? ''} /></label>
              {permissionsPicker(editing?.permissions ?? [])}
            </ActionForm>
          </section>
        )}
      </main>
    );
  }

  // -------------------------------------------------------------- account
  const accountId = field(search.compte);
  if (scopeIdFormat.test(accountId)) {
    const data = await accountDetails(settings, actor, accountId).catch(refused);
    if (!data) return denied;
    const { account } = data;
    const back = `${path}?compte=${account.id}`;
    const assignScopes = contexts;
    const roles = (await accessOverview(settings, actor, field(search.portee) || assignScopes[0]?.id || '').catch(() => null))?.roles ?? [];
    const target = field(search.portee) || assignScopes[0]?.id || '';
    return (
      <main id="contenu" className="studio">
        {crumbs([account.display_name ?? t('acces.account')])}
        <section className="studio-heading"><p className="eyebrow">{t('acces.account_line', { origin: t(origins[account.origin]) })}</p><h1>{account.display_name ?? t('acces.account_unnamed')}</h1>
          <p>{account.email ?? t('acces.no_email')}{t('acces.created_on', { at: moment(account.created_at) })}{' '}
            {account.disabled_at ? <Badge tone="danger">{t('acces.disabled_with_reason', { reason: account.disabled_reason ?? '' })}</Badge> : <Badge tone="ok">{t('state.active_m')}</Badge>}</p></section>
        {notice}
        <Panel title={t('acces.granted_roles')} id="attributions">
          {data.grants.length === 0 ? <p>{t('acces.no_role')}</p> : (
            <Table label={t('acces.grants')} head={[t('acces.role'), t('common.scope'), t('common.period'), t('common.justification'), t('common.state'), '']}>
              {data.grants.map(item => (
                <tr key={item.grant_id}>
                  <td>{item.role_label ?? item.role_code}{item.delegated_from && <Badge tone="info">{t('acces.delegation')}</Badge>}</td>
                  <td>{item.scope_label}{item.include_descendants ? t('acces.and_descendants') : ''}</td>
                  <td>{moment(item.effective_from)} → {item.effective_until ? moment(item.effective_until) : t('acces.no_term')}</td>
                  <td>{item.reason ?? '—'}{item.granted_by_name && <p className="muted">{t('acces.granted_by', { name: item.granted_by_name })}</p>}</td>
                  <td>{item.revoked_at ? <Badge tone="muted">{t('acces.revoked_with_reason', { reason: item.revoke_reason ?? '' })}</Badge> : <Badge tone="ok">{t('common.in_force')}</Badge>}</td>
                  <td>{!item.revoked_at && !data.self && (
                    <ActionForm inline action={api + 'revoke'} back={back} hidden={{ grantId: item.grant_id, accountId: account.id }} submit={t('common.remove')}>
                      <input name="reason" required maxLength={500} aria-label={t('acces.removal_reason')} placeholder={t('common.justification')} />
                    </ActionForm>
                  )}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        {!data.self && assignScopes.length > 0 && (
          <Editor summary={t('acces.grant_role')}>
            <form method="get" action={path} className="studio-inline"><input type="hidden" name="compte" value={account.id} />
              <select name="portee" defaultValue={target} aria-label={t('common.scope')}>{assignScopes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
              <button className="secondary" type="submit">{t('acces.pick_scope')}</button></form>
            <ActionForm action={api + 'grants'} back={back} hidden={{ accountId: account.id, scopeId: target }} submit={t('acces.grant')}
              confirm={t('acces.grant_help')}>
              <label className="studio-wide">{t('acces.role')}<select name="role" required>{roles.filter(item => item.assignable).map(item => <option key={item.code} value={item.code}>{item.label ?? item.code}{item.description ? ' — ' + item.description : ''}</option>)}</select></label>
              <label className="check"><input type="checkbox" name="includeDescendants" defaultChecked /> {t('acces.include_descendants')}</label>
              <label>{t('acces.until')}<input type="datetime-local" name="effectiveUntil" /></label>
              <label className="studio-wide">{t('common.justification')}<input name="reason" required maxLength={500} /></label>
            </ActionForm>
          </Editor>
        )}
        <Panel title={t('common.sessions')} id="sessions">
          {data.sessions.length === 0 ? <p>{t('acces.no_session')}</p> : (
            <Table label={t('common.sessions')} head={[t('acces.opened_at'), t('acces.expires_at'), t('common.state')]}>
              {data.sessions.map((item, index) => <tr key={index}><td>{moment(item.started_at)}</td><td>{moment(item.expires_at)}</td>
                <td>{item.revoked_at ? t('acces.revoked') : new Date(item.expires_at) < new Date() ? t('acces.expired') : t('state.active_f')}</td></tr>)}
            </Table>
          )}
          {data.manageable && !data.self && (
            <ActionForm inline action={api + 'reset-password'} back={back} hidden={{ accountId: account.id }} submit={t('acces.reset_password')}>
              <input name="password" type="text" required maxLength={200} placeholder={t('acces.new_password')} aria-label={t('acces.new_password')} autoComplete="off" />
            </ActionForm>
          )}
          {data.manageable && !data.self && <div className="studio-actions">
            <ActionForm inline action={api + 'sessions'} back={back} hidden={{ accountId: account.id }} submit={t('acces.revoke_sessions')} />
            {account.disabled_at
              ? <ActionForm inline action={api + 'enable'} back={back} hidden={{ accountId: account.id }} submit={t('acces.enable_account')} />
              : <ActionForm inline action={api + 'disable'} back={back} hidden={{ accountId: account.id }} submit={t('acces.disable_account')}>
                  <input name="reason" required maxLength={500} aria-label={t('acces.disable_reason')} placeholder={t('common.justification')} />
                </ActionForm>}
          </div>}
        </Panel>
      </main>
    );
  }

  // ---------------------------------------------------------------- audit
  const scopeId = field(search.scope);
  if (field(search.vue) === 'journal' && scopeIdFormat.test(scopeId)) {
    const data = await auditTrail(settings, actor, scopeId, field(search.prefixe) || undefined, field(search.avant) || undefined).catch(refused);
    if (!data) return denied;
    const last = data.events.at(-1);
    return (
      <main id="contenu" className="studio">
        {crumbs([t('acces.audit')])}
        <section className="studio-heading"><p className="eyebrow">{t('acces.traceability')}</p><h1>{t('acces.audit')}</h1>
          <p>{t('acces.audit_help')}</p></section>
        <form method="get" action={path} className="studio-inline"><Hidden values={{ vue: 'journal', scope: scopeId }} />
          <input name="prefixe" defaultValue={field(search.prefixe)} placeholder={t('acces.action_prefix')} aria-label={t('acces.filter_action')} pattern="[a-z][a-z0-9_.]{0,40}" />
          <button className="secondary" type="submit">{t('common.filter')}</button></form>
        <Table label={t('common.events')} head={[t('common.date'), t('common.action'), t('common.outcome'), t('common.author'), t('common.scope'), t('acces.correlation')]}>
          {data.events.map(item => (
            <tr key={item.id}><td>{moment(item.occurred_at)}</td><td><code>{item.action}</code></td>
              <td>{item.outcome === 'allowed' ? <Badge tone="ok">{t('acces.allowed')}</Badge> : <Badge tone="danger">{item.outcome === 'denied' ? t('acces.refused') : t('acces.failed')}</Badge>}</td>
              <td>{item.actor_id ? <a href={`${path}?compte=${item.actor_id}`}>{item.actor_name ?? item.actor_id.slice(0, 8)}</a> : '—'}</td>
              <td>{item.scope_label ?? t('scope.level.platform')}</td><td><code>{item.correlation_id.slice(0, 8)}</code></td></tr>
          ))}
        </Table>
        {last && data.events.length === 100 && <p><a href={`${path}?vue=journal&scope=${scopeId}&prefixe=${field(search.prefixe)}&avant=${new Date(last.occurred_at).toISOString()}`}>{t('acces.older_events')}</a></p>}
      </main>
    );
  }

  // ---------------------------------------------------------------- scope
  if (scopeIdFormat.test(scopeId)) {
    const data = await accessOverview(settings, actor, scopeId, field(search.q)).catch(refused);
    if (!data) return denied;
    const back = `${path}?scope=${scopeId}`;
    const link = field(search.lien);
    return (
      <main id="contenu" className="studio">
        {crumbs([data.scope.label])}
        <section className="studio-heading"><p className="eyebrow">{t('acces.title')}</p><h1>{data.scope.label}</h1>
          <p className="studio-actions"><a href={`${path}?vue=roles`}>{t('acces.roles_permissions')}</a> <a href="/administration/guide">{t('acces.who_does_what')}</a>
            {data.rights.audit && <a href={`${path}?vue=journal&scope=${scopeId}`}>{t('acces.audit')}</a>}</p></section>
        {notice}
        {link.startsWith(settings.origin.origin + '/invitation/') && (
          <section className="studio-notice success" role="status"><p>{t('acces.invite_created')}</p>
            <p><input readOnly value={link} aria-label={t('acces.invite_link')} className="studio-wide" /></p></section>
        )}
        {data.rights.read && (
          <Panel title={t('acces.accounts')} id="comptes" actions={
            <form method="get" action={path} className="studio-inline"><input type="hidden" name="scope" value={scopeId} />
              <input name="q" defaultValue={field(search.q)} placeholder={t('acces.name_or_email')} aria-label={t('acces.search_account')} maxLength={100} />
              <button className="secondary" type="submit">{t('common.search')}</button></form>}>
            {data.accounts.length === 0 ? <p>{t('acces.no_account')}</p> : (
              <Table label={t('acces.accounts')} head={[t('common.name'), t('common.email'), t('acces.origin'), t('acces.roles'), t('common.sessions'), t('common.state')]}>
                {data.accounts.map(item => (
                  <tr key={item.id}><td><a href={`${path}?compte=${item.id}`}>{item.display_name ?? (t('acces.account') + ' ') + item.id.slice(0, 8)}</a></td>
                    <td>{item.email ?? '—'}</td><td>{t(origins[item.origin])}</td><td>{item.grants}</td><td>{item.sessions}</td>
                    <td>{item.disabled_at ? <Badge tone="danger">{t('common.disabled')}</Badge> : <Badge tone="ok">{t('state.active_m')}</Badge>}</td></tr>
                ))}
              </Table>
            )}
          </Panel>
        )}
        {data.rights.manage && (
          <Editor summary={t('acces.invite_person')}>
            <form method="post" action={api + 'invitations'} className="studio-form">
              <Hidden values={{ scopeId }} />
              <label>{t('common.full_name')}<input name="displayName" required maxLength={200} /></label>
              <label>{t('acces.email_optional')}<input name="email" type="email" maxLength={254} /></label>
              <label className="studio-wide">{t('acces.role')}<select name="role" required>{data.roles.filter(item => item.assignable).map(item => <option key={item.code} value={item.code}>{item.label ?? item.code}{item.description ? ' — ' + item.description : ''}</option>)}</select></label>
              <label>{t('acces.validity_days')}<input name="validDays" type="number" min={1} max={30} defaultValue={7} required /></label>
              <label>{t('acces.role_until')}<input type="datetime-local" name="effectiveUntil" /></label>
              <label className="check"><input type="checkbox" name="includeDescendants" value="true" defaultChecked /> {t('acces.include_descendants')}</label>
              <label className="studio-wide">{t('common.justification')}<input name="reason" required maxLength={500} /></label>
              <p className="studio-wide studio-help">{t('acces.invite_help')}</p>
              <div className="studio-wide"><button className="action" type="submit">{t('acces.create_invite')}</button></div>
            </form>
          </Editor>
        )}
        {data.invitations.length > 0 && (
          <Panel title={t('acces.invitations')} id="invitations">
            <Table label={t('acces.invitations')} head={[t('common.person'), t('acces.role'), t('common.scope'), t('acces.expires_at'), t('common.state'), '']}>
              {data.invitations.map(item => (
                <tr key={item.id}><td>{item.display_name}{item.email && <p className="muted">{item.email}</p>}</td><td>{item.role_code}</td>
                  <td>{item.scope_label}</td><td>{moment(item.expires_at)}</td><td>{invitationState(item, t)}</td>
                  <td>{data.rights.manage && !item.accepted_at && !item.revoked_at &&
                    <ActionForm inline action={api + 'revoke-invitation'} back={back} hidden={{ invitationId: item.id, scopeId }} submit={t('common.remove')} />}</td></tr>
              ))}
            </Table>
          </Panel>
        )}
      </main>
    );
  }

  return (
    <main id="contenu" className="studio">
      {crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('acces.title')}</h1>
        <p>{t('acces.lead')}</p>
        <p><a href={`${path}?vue=roles`}>{t('acces.roles_permissions')}</a></p></section>
      {notice}
      {contexts.length === 0 ? <p className="card-note">{t('common.no_scope')}</p> : (
        <ul className="program-grid">{contexts.map(item => <li key={item.id} className="program-card"><p className="eyebrow">{item.nature}</p>
          <h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>
      )}
    </main>
  );
}
