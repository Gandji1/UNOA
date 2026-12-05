import { speak } from '@/lib/i18n/locale';
export default async function NotFound() {
  const { t } = await speak();
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('nf.title')}</h1>
        <p>{t('nf.lead')}</p>
        <p className="hero-actions"><a className="action" href="/">{t('nf.home')}</a> <a className="secondary" href="/formations">{t('nav.programs')}</a></p>
      </section>
    </main>
  );
}
