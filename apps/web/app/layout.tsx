import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { currentSite } from '@/lib/site/store';
import { navigation } from '@/lib/iam/navigation';
import { speak } from '@/lib/i18n/locale';
import { Shell, type ShellWords } from './shell';
import './styles.css';

// Brand, titles and footer come from the public site of the requested host.
// Without a configured site, the chrome stays neutral.
//
// L'icône du navigateur et l'image affichée à la place d'un lien partagé sont
// le logo que l'établissement a publié ; la marque de la plateforme ne sert que
// de repli, pour qu'un hôte non configuré ne soit pas sans visage et qu'un
// établissement ne porte jamais la marque d'un autre.
const platformMark = { icon: '/marque/icone-512.png', apple: '/marque/icone-180.png', share: '/marque/partage.jpg' };

export async function generateMetadata(): Promise<Metadata> {
  const [site, { t }, list] = await Promise.all([currentSite(), speak(), headers()]);
  const host = list.get('host');
  // Les réseaux sociaux exigent une adresse absolue : elle est construite depuis
  // l'hôte demandé, car la plateforme sert plusieurs établissements.
  const base = host ? new URL((list.get('x-forwarded-proto') ?? 'https') + '://' + host) : undefined;
  const mark = site?.logo_url ?? platformMark.icon;
  const share = site?.logo_url ?? platformMark.share;
  return {
    metadataBase: base,
    title: site ? { template: '%s · ' + site.short_name, default: site.name } : { template: '%s', default: t('shell.unconfigured') },
    description: site?.tagline ?? undefined,
    icons: { icon: mark, shortcut: mark, apple: site?.logo_url ?? platformMark.apple },
    openGraph: site
      ? { type: 'website', siteName: site.name, title: site.name, description: site.tagline ?? undefined,
          locale: site.language, images: [{ url: share, alt: site.name }] }
      : undefined,
    twitter: site ? { card: 'summary_large_image', title: site.name, description: site.tagline ?? undefined, images: [share] } : undefined,
    // Seul un site publié est indexable ; un hôte sans site configuré ne l'est
    // pas, et les espaces authentifiés sont écartés par `robots.ts`.
    robots: site ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export const viewport: Viewport = { themeColor: '#072f6b', width: 'device-width', initialScale: 1 };

export default async function Layout({ children }: { children: ReactNode }) {
  const [site, nav, voice] = await Promise.all([currentSite(), navigation(), speak()]);
  const { t, resolved } = voice;
  const words: ShellWords = {
    campus: t('shell.campus'), spaces: t('shell.campus_spaces'), mainNav: t('shell.main_nav'),
    quickAccess: t('shell.quick_access'), menuSpaces: t('shell.menu_spaces'), closeMenu: t('shell.close_menu'),
    homeOf: t('shell.home_of'), unconfigured: t('shell.unconfigured'),
    ecoOn: t('shell.eco_on'), ecoOff: t('shell.eco_off'), ecoTitle: t('shell.eco_title'),
    myAccount: t('shell.my_account'), addAccount: t('shell.add_account'), signOut: t('shell.sign_out'),
    signIn: t('shell.sign_in'), darkTitle: t('shell.dark_title'),
    language: t('shell.language'), changeLanguage: t('shell.language_change'),
    searchLabel: t('search.label'), searchPlaceholder: t('search.placeholder'),
    searchSubmit: t('search.submit'),
  };
  return (
    <html lang={resolved.language} dir={resolved.direction}>
      <body>
        <a className="skip" href="#contenu">{t('shell.skip')}</a>
        <Shell signedIn={nav.signedIn} accounts={nav.accounts} groups={nav.groups} brand={site?.short_name ?? null}
          title={site?.name ?? ''} words={words} language={resolved.language}
          languages={resolved.offered.map(item => ({ language: item.language, endonym: item.endonym }))}>
          {children}
          <footer className="site-footer">
            {site && <p>{site.footer ?? site.name}</p>}
            {site?.contact && <p className="footer-contact">{site.contact}</p>}
            <p className="footer-links">
              {site?.legal_notice && <a href="/mentions-legales">{t('shell.legal')}</a>}
              {site?.privacy_notice && <a href="/confidentialite">{t('shell.privacy')}</a>}
              {site?.about && <a href="/a-propos">{t('shell.about')}</a>}
            </p>
          </footer>
        </Shell>
      </body>
    </html>
  );
}
