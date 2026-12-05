import type { Metadata } from 'next';
import { passwordRule } from '../password-rule';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('up.title') };
}
export const dynamic = 'force-dynamic';

const errors: Record<string, Key> = {
  '400': 'signup.check_all',
  '403': 'signup.closed',
  '409': 'signup.identifier_taken', '422': 'signup.password_mismatch',
  '503': 'error.503',
};

export default async function Inscription({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { t } = await speak();
  const rule = await passwordRule();
  const { erreur } = await searchParams;
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('up.title')}</h1>
        <p>{t('up.lead')}</p>
        {erreur && t(errors[erreur]) && <p className="studio-notice" role="alert">{t(errors[erreur])}</p>}
        <form action="/api/v1/auth/register" method="post" className="studio-form">
          <label className="studio-wide">{t('up.full_name')}<input name="displayName" required maxLength={200} autoComplete="name" /></label>
          <label className="studio-wide">{t('up.email_optional')}<input name="email" type="email" maxLength={254} autoComplete="email" /></label>
          <label className="studio-wide">{t('up.identifier')}<input name="login" required minLength={3} maxLength={120} pattern="[a-z0-9][a-z0-9._@-]{2,119}" autoComplete="username" /></label>
          <label>{t('sign.password')}<input name="password" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
          <label>{t('common.confirmation')}<input name="confirm" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
          <p className="studio-wide studio-help">{rule.help}</p>
          <div className="studio-wide"><button className="action" type="submit">{t('up.create')}</button></div>
        </form>
        <p>{t('up.already')} <a href="/connexion">{t('shell.sign_in')}</a></p>
      </section>
    </main>
  );
}
