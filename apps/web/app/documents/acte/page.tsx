import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { act, actKinds, isActKind } from '@/lib/documents/acts';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { speak } from '@/lib/i18n/locale';
import { DocumentBody, DocumentSheet, type SheetWords } from '../sheet';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('act.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';

export default async function Acte({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t, resolved } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value)
    .catch(() => null);
  if (!actor) redirect('/connexion?statut=expire');

  const query = await searchParams;
  const nature = field(query.nature);
  const id = field(query.id);
  const piece = isActKind(nature) && id
    ? await act(settings, actor, nature, id, resolved.language).catch(() => null)
    : null;

  if (!piece) {
    return (
      <main id="contenu" className="page">
        <section className="account-panel"><h1>{t('act.title')}</h1><p role="alert">{t('act.not_found')}</p></section>
      </main>
    );
  }

  const words: SheetWords = {
    number: t('doc.number'), issuedOn: t('doc.issued_on'), signedBy: t('doc.signed_by'),
    noSignature: t('doc.no_signature'), verify: t('doc.verify'), verifyCode: t('doc.verify_code'),
    fingerprint: t('doc.fingerprint'), seal: t('doc.seal'), qr: t('doc.qr'), legal: t('doc.legal'),
    print: t('doc.print'), noLegalIdentity: t('doc.no_legal_identity'),
  };

  return (
    <main id="contenu" className="page">
      <DocumentSheet
        identity={{ institution: piece.institution, legalName: piece.legal_name, contact: piece.contact }}
        kind={t(actKinds[piece.kind])}
        number={piece.number}
        title={piece.subject}
        issuedAt={piece.issued_at ? moment(piece.issued_at) : null}
        signatures={piece.signatures.map(item => ({ signer: item.signer ?? '—', at: moment(item.at) }))}
        fingerprint={piece.fingerprint}
        legalNotice={piece.legal_notice}
        words={words}
      >
        {/* Un acte composé par la plateforme présente ses mentions traduites ;
            un acte rédigé par l'établissement présente son texte tel quel. */}
        {piece.fields
          ? <dl className="doc-fields">{piece.fields.map(entry => (
              <div key={entry.key}><dt>{t(entry.key)}</dt><dd>{entry.value}</dd></div>
            ))}</dl>
          : <DocumentBody text={piece.body} />}
      </DocumentSheet>
    </main>
  );
}
