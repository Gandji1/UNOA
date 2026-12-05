import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { currentSite } from '@/lib/site/store';
import { publicExams } from '@/lib/external/store';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.national_exams') };
}
export const dynamic = 'force-dynamic';

// Official information only: the authority named on each item organises the
// examination and issues its results and diplomas.
export default async function ExamensNationaux() {
  const { t } = await speak();
  const settings = iamSettings();
  const site = settings ? await currentSite() : null;
  const exams = settings ? await publicExams(settings, site?.scope_id ?? null).catch(() => []) : [];
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('nav.national_exams')}</h1>
        <p><strong>{t('pexn.organised_by')}</strong> {t('pexn.help')}</p>
        <p>{t('pexn.internal_note')}</p>
        {exams.length === 0 ? <p>{t('pexn.none')}</p> : (
          <ul className="program-grid">{exams.map(item => (
            <li key={item.id} className="program-card">
              <p className="eyebrow">{t('pexn.authority_line', { authority: item.authority })}</p>
              <h2>{item.title}</h2>
              <p className="muted">{t('pexn.published_by', { session: item.session_label, scope: item.scope_label })}</p>
              <p>{item.description}</p>
              {item.official_url && <p><a href={item.official_url} rel="noopener noreferrer">{t('pexn.official_source')}</a></p>}
            </li>
          ))}</ul>
        )}
        <p><a className="action" href="/examens-nationaux/suivi">{t('pexn.declare')}</a></p>
      </section>
    </main>
  );
}
