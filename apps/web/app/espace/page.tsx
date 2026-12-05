import type { Metadata } from 'next';
import { passwordRule } from '../password-rule';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { readableScopes } from '@/lib/config/store';
import { readableTerritories } from '@/lib/territory/store';
import { orgContexts } from '@/lib/org/store';
import { catalogContexts } from '@/lib/catalog/access';
import { myOfferings } from '@/lib/lms/offerings';
import { siteContexts } from '@/lib/site/store';
import { lmsContexts } from '@/lib/lms/studio';
import { sessionAccount } from '@/lib/iam/sessions';
import { accountDetails } from '@/lib/iam/admin';
import { contactSettings } from '@/lib/notifications/admin';
import { credentialState } from '@/lib/iam/local';
import { navigation } from '@/lib/iam/navigation';
import { ActionForm, Badge } from '../administration/forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.my_space') };
}
export const dynamic = 'force-dynamic';

export default async function Espace({ searchParams }: { searchParams: Promise<{ statut?: string; error?: string; message?: string; changer?: string }> }) {
  const { moment, t } = await speak();
  const rule = await passwordRule();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const token = (await cookies()).get(cookieName(settings, 'session'))?.value;
  let account: string | null;
  try {
    account = await sessionAccount(settings, token);
  } catch {
    redirect('/connexion?statut=indisponible');
  }
  if (!account) redirect('/connexion');

  const { statut, error, message, changer } = await searchParams;
  const [me, menu, contact] = await Promise.all([accountDetails(settings, account, account), navigation(), contactSettings(settings, account)]);
  const credential = await credentialState(settings, account);
  const administration = menu.groups.some(group => group.items.some(item => item.href.startsWith('/administration')));
  const own = me.grants.filter(item => !item.revoked_at && !item.delegated_from && (!item.effective_until || new Date(item.effective_until) > new Date()));
  const [configuration, territories, structures, catalogue] = await Promise.all([
    readableScopes(settings, account).catch(() => []),
    readableTerritories(settings, account).catch(() => []),
    orgContexts(settings, account).catch(() => []),
    catalogContexts(settings, account).catch(() => []),
  ]);
  const [learning, studio, sites] = await Promise.all([
    myOfferings(settings, account).catch(() => []),
    lmsContexts(settings, account).catch(() => []),
    siteContexts(settings, account).catch(() => []),
  ]);
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('nav.my_space')}</h1>
        {statut === 'indisponible'
          ? <p role="status">{t('me.sign_out_failed')}</p>
          : <p>{t('me.session_active')}</p>}
        <Notice t={t} error={error} message={message} />
        {administration && <p><a className="action" href="/administration">{t('me.admin_console')}</a></p>}
        <p><a href="/apprendre">{t('me.my_courses', { count: learning.length > 0 ? ` (${learning.length})` : '' })}</a> · <a href="/candidature">{t('car.my_applications')}</a></p>
        {[configuration, territories, structures, catalogue, studio, sites].every(list => list.length === 0) && !administration &&
          <p className="muted">{t('me.no_admin_role')}</p>}
      </section>
      <section className="account-panel" aria-labelledby="profil">
        <h2 id="profil">{t('common.profile')}</h2>
        <ActionForm action="/api/v1/iam/profile" back="/espace" submit={t('me.save_profile')}>
          <label>{t('common.full_name')}<input name="displayName" required maxLength={200} defaultValue={me.account.display_name ?? ''} /></label>
          <label>{t('me.contact_email')}<input name="email" type="email" maxLength={254} defaultValue={me.account.email ?? ''} /></label>
        </ActionForm>
      </section>
      {me.grants.length > 0 && (
        <section className="account-panel" aria-labelledby="roles">
          <h2 id="roles">{t('me.my_roles')}</h2>
          <ul>{me.grants.map(item => (
            <li key={item.grant_id}>{item.role_label ?? item.role_code} — {item.scope_label}
              {item.effective_until && t('me.until_prefix') + moment(item.effective_until) + ')'}{' '}
              {item.revoked_at ? <Badge tone="muted">{t('me.withdrawn')}</Badge> : item.delegated_from ? <Badge tone="info">{t('me.delegation_received')}</Badge> : null}</li>
          ))}</ul>
          {own.length > 0 && (
            <details><summary>{t('me.delegate_role')}</summary>
              <ActionForm action="/api/v1/iam/delegate" back="/espace" submit={t('me.delegate')} confirm={t('me.delegation_help')}>
                <label>{t('common.role')}<select name="grantId">{own.map(item => <option key={item.grant_id} value={item.grant_id}>{item.role_label ?? item.role_code} — {item.scope_label}</option>)}</select></label>
                <label>{t('me.delegate_to')}<input name="accountId" required pattern="[0-9a-fA-F-]{36}" /></label>
                <label>{t('common.end_utc')}<input type="datetime-local" name="effectiveUntil" required /></label>
                <label>{t('common.justification')}<input name="reason" required maxLength={500} /></label>
              </ActionForm>
            </details>
          )}
        </section>
      )}
      <section className="account-panel" aria-labelledby="contact">
        <h2 id="contact">{t('me.language_contacts')}</h2>
        <ActionForm action="/api/v1/notifications/contact" back="/espace" submit={t('common.save')}>
          <label>{t('me.message_language')}<select name="language" defaultValue={contact.language ?? ''}><option value="">{t('me.site_language')}</option>
            <option value="fr">{t('language.fr')}</option><option value="en">{t('language.en')}</option></select></label>
          <label>{t('me.phone')}<input name="phone" type="tel" defaultValue={contact.phone ?? ''} placeholder="+229…" maxLength={20} /></label>
        </ActionForm>
        {(['email', 'sms'] as const).map(channel => (
          <div key={channel} className="studio-actions">{channel === 'email' ? t('common.email') : t('notify.channel.sms')} : {contact.current[channel] ? <Badge tone="ok">{t('me.accepted')}</Badge> : <Badge tone="muted">{t('state.refused_lc')}</Badge>}{' '}
            <ActionForm inline action="/api/v1/notifications/consent" back="/espace" hidden={{ channel, granted: contact.current[channel] ? 'false' : 'true' }}
              submit={contact.current[channel] ? t('me.withdraw_consent') : t('me.accept_messages')} /></div>
        ))}
        {(contact.current.email || contact.current.sms) && (
          <details><summary>{t('me.choose_messages')}</summary>
            <ul>{contact.events.flatMap(item => (['email', 'sms'] as const).filter(channel => contact.current[channel]).map(channel => {
              const enabled = contact.preferences.find(pref => pref.event_code === item.code && pref.channel === channel)?.enabled ?? true;
              return <li key={item.code + channel}><code>{item.code}</code> · {channel === 'email' ? 'courriel' : t('notify.channel.sms')} : {enabled ? t('me.on') : t('me.off')}{' '}
                <ActionForm inline action="/api/v1/notifications/preference" back="/espace" hidden={{ event: item.code, channel, enabled: enabled ? 'false' : 'true' }}
                  submit={enabled ? t('me.turn_off') : t('me.turn_on')} /></li>;
            }))}</ul>
          </details>
        )}
        <p><a href="/api/v1/notifications/contact/export">{t('me.export_consents')}</a></p>
      </section>
      {credential && (
        <section className="account-panel" aria-labelledby="mot-de-passe-titre" id="mot-de-passe">
          <h2 id="mot-de-passe-titre">{t('me.id_password')}</h2>
          {(credential.must_change || changer) && <p className="studio-notice" role="alert">{t('me.password_help')}</p>}
          <p>{t('me.identifier_prefix')} <code>{credential.login}</code>{credential.totp ? t('me.code_required') : ''}</p>
          {credential.totp && (
            <details><summary>{t('me.turn_off_code_long')}</summary>
              <ActionForm action="/api/v1/auth/code" back="/espace" submit={t('me.turn_off_code')}
                confirm={t('me.code_warning')}>
                <label>{t('me.current_password')}<input name="current" type="password" required autoComplete="current-password" /></label>
              </ActionForm>
            </details>
          )}
          <ActionForm action="/api/v1/auth/password" back="/espace" submit={t('me.change_password')}>
            <label>{t('me.current_password')}<input name="current" type="password" required autoComplete="current-password" /></label>
            <label>{t('me.new_password', { rule: rule.help })}
              <input name="password" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
          </ActionForm>
        </section>
      )}
      <section className="account-panel" aria-labelledby="sessions">
        <h2 id="sessions">{t('common.sessions')}</h2>
        <p>{t('me.account_id_prefix')} <code>{account}</code></p>
        <p>{me.sessions.filter(item => !item.revoked_at && new Date(item.expires_at) > new Date()).length} session(s) active(s).</p>
        <ActionForm inline action="/api/v1/iam/sessions" back="/connexion" hidden={{ accountId: account }} submit={t('me.close_sessions')} />
        <form action="/api/v1/auth/logout" method="post">
          <button className="action" type="submit">{t('me.sign_out')}</button>
        </form>
      </section>
    </main>
  );
}
