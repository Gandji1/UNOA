import type { Metadata } from 'next';
import { passwordRule } from '../../password-rule';
import { iamSettings } from '@/lib/iam/settings';
import { invitationPreview } from '@/lib/iam/admin';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('inv.title'), robots: { index: false } };
}
export const dynamic = 'force-dynamic';

const states: Record<string, Key> = {
  accepted: 'invite.already_accepted', revoked: 'invite.revoked', expired: 'invite.expired',
};
const errors: Record<string, Key> = {
  '400': 'signup.check_identifier',
  '409': 'signup.identifier_taken', '410': 'invite.unusable',
  '422': 'signup.password_mismatch', '503': 'error.503',
};

export default async function Invitation({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ erreur?: string }> }) {
  const { moment, t } = await speak();
  const rule = await passwordRule();
  const { token } = await params;
  const { erreur } = await searchParams;
  const settings = iamSettings();
  const preview = settings ? await invitationPreview(settings, token).catch(() => null) : null;
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('inv.title')}</h1>
        {!preview ? <p>{t('inv.invalid')}</p> : preview.state !== 'pending' ? <p>{t(states[preview.state])} <a href="/connexion">{t('sign.title')}</a></p> : (
          <>
            <p>{t('inv.greeting', { name: preview.display_name ?? '' })} <strong>{preview.scope_label}</strong> {t('inv.with_role')}
              {' '}<strong>{preview.role_label}</strong>.</p>
            <p className="muted">{t('inv.valid_until', { at: moment(preview.expires_at) })}</p>
            {erreur && t(errors[erreur]) && <p className="studio-notice" role="alert">{t(errors[erreur])}</p>}
            <h2>{t('inv.create_access')}</h2>
            <form action="/api/v1/auth/invitation" method="post" className="studio-form">
              <input type="hidden" name="invitation" value={token} />
              <label className="studio-wide">{t('up.identifier')}<input name="login" required minLength={3} maxLength={120} pattern="[a-z0-9][a-z0-9._@-]{2,119}" autoComplete="username" /></label>
              <label>{t('sign.password')}<input name="password" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
              <label>{t('common.confirmation')}<input name="confirm" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
              <p className="studio-wide studio-help">{rule.help}</p>
              <div className="studio-wide"><button className="action" type="submit">{t('inv.accept')}</button></div>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
