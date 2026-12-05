import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { levelLabels, publicArchive } from '@/lib/theses/store';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('thes.title') };
}
export const dynamic = 'force-dynamic';

export default async function Memoires() {
  const { moment, t } = await speak();
  const settings = iamSettings();
  const items = settings ? await publicArchive(settings).catch(() => []) : [];
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('thes.title')}</h1>
        <p>{t('arch.lead')}</p>
        {items.length === 0 ? <p>{t('arch.none')}</p> : (
          <ul>{items.map(item => <li key={item.id}><strong>{item.title}</strong> — {item.author} · {t(levelLabels[item.level])} · {item.institution} · {t('arch.deposited_on')} {moment(item.deposited_at)}
            {item.open ? <> · <a href={`/api/v1/thesis/drafts/${item.draft_id}`}>{t('arch.download')}</a></> : <> · {t('arch.embargo_until')} {item.embargo_until}</>}</li>)}</ul>
        )}
        <p><a href="/memoires/mes">{t('arch.mine')}</a></p>
      </section>
    </main>
  );
}
