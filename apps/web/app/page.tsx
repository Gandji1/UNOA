import { iamSettings } from '@/lib/iam/settings';
import { publicPrograms } from '@/lib/catalog/public';
import { currentSite } from '@/lib/site/store';
import { SiteMissing } from './site-missing';
import { ProgramCard } from './program-card';
import { speak } from '@/lib/i18n/locale';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { t } = await speak();
  const site = await currentSite();
  if (!site) return <SiteMissing />;
  const programs = await publicPrograms(iamSettings()!, site.site_id).catch(() => []);
  const kinds = [...new Set(programs.map(item => item.kind_label))].sort((a, b) => a.localeCompare(b, site.language));
  return (
    <main id="contenu" className="page">
      <section className="campus-welcome">
        <div className="welcome-copy">
          {site.tagline && <span className="intro-loc">{site.tagline}</span>}
          <h1>{site.hero_title ?? site.name}</h1>
          {site.hero_text && <p>{site.hero_text}</p>}
          <div className="welcome-tools">
            <a className="admit" href="/formations">{t('home.see_programs')}</a>
            {kinds.length > 0 && (
              <details className="orient">
                <summary>{t('home.guide_me')}</summary>
                <div className="orient-panel">
                  <img src="/orientation-diplomee.webp" alt="" width="90" height="122" />
                  <div><p>Quel type de formation souhaitez-vous explorer ?</p>
                    <ul>{kinds.map(kind => <li key={kind}><a href={'/formations?nature=' + encodeURIComponent(kind)}>{kind}</a></li>)}</ul></div>
                </div>
              </details>
            )}
          </div>
        </div>
        <div className="hero-photo"><img src={site.hero_image_url ?? '/accueil-diplomee.webp'} alt="" width="378" height="381" /></div>
      </section>

      <section className="panel" aria-labelledby="catalogue-title">
        <div className="panel-top">
          <div><h2 id="catalogue-title">{t('home.catalogue')}</h2>
            <p className="muted">{t('home.lead')}</p></div>
          {programs.length > 0 && <a className="secondary" href="/formations">{t('home.search_compare')}</a>}
        </div>
        {programs.length === 0 ? (
          <p>{t('home.none_yet')} <a href="/structures">{t('home.our_units')}</a>.</p>
        ) : (
          <>
            <form method="get" action="/formations" className="filters compact" role="search" aria-label={t('home.search')}>
              <label className="grow">{t('common.research')}<input type="search" name="q" placeholder={t('home.search_hint')} /></label>
              <label>{t('home.level_or_kind')}<select name="nature" defaultValue=""><option value="">{t('common.all_m')}</option>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
              <button className="action" type="submit">{t('common.search')}</button>
            </form>
            <ul className="program-grid">{programs.slice(0, 6).map(item => <ProgramCard key={item.program_id} item={item} />)}</ul>
          </>
        )}
      </section>
    </main>
  );
}
