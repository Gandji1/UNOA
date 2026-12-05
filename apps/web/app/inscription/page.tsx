import type { Metadata } from 'next';
import { passwordRule } from '../password-rule';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Créer un compte' };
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
        <h1>Créer un compte</h1>
        <p>Pour candidater à une formation et suivre vos démarches. Votre compte ne donne aucun droit d’administration.</p>
        {erreur && t(errors[erreur]) && <p className="studio-notice" role="alert">{t(errors[erreur])}</p>}
        <form action="/api/v1/auth/register" method="post" className="studio-form">
          <label className="studio-wide">Nom et prénoms<input name="displayName" required maxLength={200} autoComplete="name" /></label>
          <label className="studio-wide">Courriel (facultatif)<input name="email" type="email" maxLength={254} autoComplete="email" /></label>
          <label className="studio-wide">Identifiant de connexion<input name="login" required minLength={3} maxLength={120} pattern="[a-z0-9][a-z0-9._@-]{2,119}" autoComplete="username" /></label>
          <label>Mot de passe<input name="password" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
          <label>{t('common.confirmation')}<input name="confirm" type="password" required minLength={rule.minLength} maxLength={200} autoComplete="new-password" /></label>
          <p className="studio-wide studio-help">{rule.help}</p>
          <div className="studio-wide"><button className="action" type="submit">Créer mon compte</button></div>
        </form>
        <p>Déjà inscrit ? <a href="/connexion">{t('shell.sign_in')}</a></p>
      </section>
    </main>
  );
}
