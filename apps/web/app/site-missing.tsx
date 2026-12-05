import { speak } from '@/lib/i18n/locale';
// Shown when no published, online site is declared for the requested host.
export async function SiteMissing() {
  const { t } = await speak();
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('sm.title')}</h1>
        <p>{t('sm.lead')}</p>
        <p className="hero-actions"><a className="action" href="/espace">{t('nav.my_space')}</a></p>
      </section>
    </main>
  );
}
