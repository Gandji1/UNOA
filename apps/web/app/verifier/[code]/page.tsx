import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { categoryLabels, verify } from '@/lib/credentials/store';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Vérification', robots: { index: false } };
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
        <h1>Vérification d’un document</h1>
        {!found ? <p className="studio-notice" role="alert">Aucun document ne correspond à ce code.</p> : <>
          <p className={found.state === 'issued' ? 'studio-notice success' : 'studio-notice'} role="status">
            {found.state === 'issued' ? 'Document authentique et en vigueur.' : `Document révoqué le ${moment(found.revoked_at)}.`}
            {found.replaced_by_number ? ` Remplacé par le document n° ${found.replaced_by_number}.` : ''}</p>
          <section className="facts">
            <div><span>{t('common.type')}</span><strong>{found.type_label}</strong></div>
            <div><span>{t('common.category')}</span><strong>{categoryLabels[found.category]}</strong></div>
            <div><span>Autorité émettrice</span><strong>{found.issuing_authority}</strong></div>
            <div><span>{t('scope.level.institution')}</span><strong>{found.institution}</strong></div>
            <div><span>{t('common.number')}</span><strong>{found.number}</strong></div>
            <div><span>Délivré le</span><strong>{moment(found.issued_at)}</strong></div>
            <div><span>{t('office.titular')}</span><strong>{found.holder_initials ?? '—'}</strong></div>
          </section>
          <p className="muted">Ce registre ne délivre aucun diplôme national : les titres de l’État relèvent des autorités officielles.</p>
        </>}
      </section>
    </main>
  );
}
