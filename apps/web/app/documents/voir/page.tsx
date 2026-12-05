import type { Metadata } from 'next';
import { credentialView, stateLabels } from '@/lib/credentials/store';
import { learner, refusedAs } from '../../apprendre/session';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('common.document') };
}
export const dynamic = 'force-dynamic';

export default async function Voir({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const { id } = await searchParams;
  const view = id ? await credentialView(settings, actor, id, settings.origin.origin).catch(refusedAs(null)) : null;
  if (!view) {
    return <main id="contenu" className="page"><section className="account-panel"><h1>{t('common.document')}</h1><p role="alert">{t('dview.not_found')}</p></section></main>;
  }
  return (
    <main id="contenu" className="page">
      <article className="account-panel credential">
        <p className="eyebrow">{view.institution} · {t(stateLabels[view.state])}</p>
        <h1>{t('dview.number', { type: view.type, number: view.number })}</h1>
        <pre className="minutes">{view.rendered}</pre>
        <p>{t('dview.signed_by', { signers: view.signatures.map(item => t('dview.signature_line', { signer: item.signer ?? '', at: moment(item.at) })).join(' ; ') || '—' })}</p>
        <div className="qr" role="img" aria-label={t('dview.qr')} dangerouslySetInnerHTML={{ __html: view.qr }} />
        <p>{t('dview.verification')} <a href={view.url}>{view.url}</a></p>
        <p className="muted">{t('dview.fingerprint')} <code>{view.sha256}</code></p>
      </article>
    </main>
  );
}
