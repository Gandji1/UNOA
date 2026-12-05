import { currentSite, type PublicSite } from '@/lib/site/store';
import { Markup } from '@/lib/lms/markup';
import { SiteMissing } from './site-missing';
import { speak } from '@/lib/i18n/locale';

// Published site texts are rendered with the restricted markup: no HTML is injected.
export async function SiteTextPage({ field, title }: { field: keyof PublicSite; title: string }) {
  const { t } = await speak();
  const site = await currentSite();
  if (!site) return <SiteMissing />;
  const value = site[field];
  return (
    <main id="contenu" className="page sheet">
      <section className="page-heading"><p className="eyebrow">{site.name}</p><h1>{title}</h1></section>
      {typeof value === 'string' ? <Markup source={value} /> : <p className="card-note">{t('st.not_published')}</p>}
    </main>
  );
}
