import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { categoryLabels, verify } from '@/lib/credentials/store';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('ver2.eyebrow'), robots: { index: false } };
}
export const dynamic = 'force-dynamic';

// Public, minimal disclosure (CRED-007/008): never the full name, matricule or content.
export default async function Verification({ params }: { params: Promise<{ code: string }> }) {
  const { moment, t } = await speak();
  const { code } = await params;
  const settings = iamSettings();
  const found = settings && /^[A-Za-z2-7]{26}$/.test(code) ? await verify(settings, code) : null;
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('ver2.title')}</h1>
        {!found ? <p className="studio-notice" role="alert">{t('ver2.not_found')}</p> : <>
          <p className={found.state === 'issued' ? 'studio-notice success' : 'studio-notice'} role="status">
            {found.state === 'issued' ? t('ver2.authentic') : t('ver2.revoked_on', { at: moment(found.revoked_at) })}
            {found.replaced_by_number ? ` Remplacé par le document n° ${found.replaced_by_number}.` : ''}</p>
          <section className="facts">
            <div><span>{t('common.type')}</span><strong>{found.type_label}</strong></div>
            <div><span>{t('common.category')}</span><strong>{t(categoryLabels[found.category])}</strong></div>
            <div><span>{t('mexn.issuing_authority')}</span><strong>{found.issuing_authority}</strong></div>
            <div><span>{t('scope.level.institution')}</span><strong>{found.institution}</strong></div>
            <div><span>{t('common.number')}</span><strong>{found.number}</strong></div>
            <div><span>{t('doc.issued_on')}</span><strong>{moment(found.issued_at)}</strong></div>
            <div><span>{t('office.titular')}</span><strong>{found.holder_initials ?? '—'}</strong></div>
          </section>
          <p className="muted">{t('ver2.help')}</p>
        </>}
      </section>
    </main>
  );
}
