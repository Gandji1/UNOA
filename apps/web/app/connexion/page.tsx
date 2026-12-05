import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { developmentMode } from '@/lib/iam/local';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('sign.title') };
}
export const dynamic = 'force-dynamic';

type Search = { statut?: string | string[] };
const messages: Record<string, Key> = {
  deconnecte: 'login.signed_out',
  expire: 'login.expired',
  refuse: 'login.refused',
  code: 'login.bad_code',
  verrouille: 'login.locked',
  indisponible: 'login.unavailable',
};

export default async function Connexion({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { statut } = await searchParams;
  const settings = iamSettings();
  const message = typeof statut === 'string' ? t(messages[statut]) : undefined;
  const development = settings ? await developmentMode(settings).catch(() => false) : false;
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('sign.title')}</h1>
        {development && <p className="studio-notice" role="note">{t('sign.dev_mode')}</p>}
        {message && <p role={statut === 'deconnecte' ? 'status' : 'alert'} className="studio-notice">{message}</p>}
        {!settings ? <p>{t('sign.not_ready')}</p> : (
          <>
            <form action="/api/v1/auth/local" method="post" className="studio-form">
              <label className="studio-wide">{t('sign.identifier')}<input name="login" required autoComplete="username" maxLength={120} /></label>
              <label className="studio-wide">{t('sign.password')}<input name="password" type="password" required autoComplete="current-password" maxLength={200} /></label>
              <label className="studio-wide">{t('sign.code')}
                <input name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" maxLength={7} aria-describedby="code-aide" />
              </label>
              <p id="code-aide" className="studio-wide studio-help">{t('sign.code_help')}</p>
              <div className="studio-wide"><button className="action" type="submit">{t('shell.sign_in')}</button></div>
            </form>
            <p>{t('sign.no_account_yet')} <a href="/inscription">{t('sign.create_account')}</a></p>
            {settings.oidc && (
              <form action="/api/v1/auth/login" method="post">
                <button className="secondary" type="submit">{t('sign.institutional')}</button>
              </form>
            )}
          </>
        )}
      </section>
    </main>
  );
}
