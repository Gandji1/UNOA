import { speak } from '@/lib/i18n/locale';
// Shown when no published, online site is declared for the requested host.
export async function SiteMissing() {
  const { t } = await speak();
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>Site public non configuré</h1>
        <p>Aucun site public en ligne n’est déclaré pour cette adresse. L’administration habilitée le configure depuis
          « Mon espace › Site public » : nom, textes, mentions légales, langues et noms d’hôte.</p>
        <p className="hero-actions"><a className="action" href="/espace">{t('nav.my_space')}</a></p>
      </section>
    </main>
  );
}
