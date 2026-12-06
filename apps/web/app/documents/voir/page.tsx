import type { Metadata } from 'next';
import { credentialView, stateLabels } from '@/lib/credentials/store';
import { learner, refusedAs } from '../../apprendre/session';
import { speak } from '@/lib/i18n/locale';
import { DocumentBody, DocumentSheet, type SheetWords } from '../sheet';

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

  const words: SheetWords = {
    number: t('doc.number'), issuedOn: t('doc.issued_on'),
    signedBy: t('doc.signed_by'), noSignature: t('doc.no_signature'), verify: t('doc.verify'),
    verifyCode: t('doc.verify_code'), fingerprint: t('doc.fingerprint'), seal: t('doc.seal'),
    qr: t('doc.qr'), legal: t('doc.legal'), print: t('doc.print'), noLegalIdentity: t('doc.no_legal_identity'),
  };

  // Un document délivré se présente seul ; tout autre état se présente avec sa
  // mention, car une pièce en attente de signature ou révoquée ne doit jamais
  // pouvoir passer pour un acte.
  const status = view.state === 'issued' ? undefined
    : <p className="studio-notice" role="note">{t(stateLabels[view.state])}</p>;

  return (
    <main id="contenu" className="page">
      <DocumentSheet
        identity={{ institution: view.institution, legalName: view.legal_name, contact: view.contact }}
        kind={view.type}
        number={view.number}
        title={t('doc.act_title', { type: view.type, number: view.number })}
        status={status}
        issuedAt={view.issued_at ? moment(view.issued_at) : null}
        signatures={view.signatures.map(item => ({ signer: item.signer ?? '—', at: moment(item.at) }))}
        qr={view.qr}
        url={view.url}
        code={view.verification_code}
        fingerprint={view.sha256}
        legalNotice={view.legal_notice}
        words={words}
      >
        <DocumentBody text={view.rendered} />
      </DocumentSheet>
    </main>
  );
}
