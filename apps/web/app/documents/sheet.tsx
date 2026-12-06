import type { ReactNode } from 'react';
import { PrintAction } from './print';

// La feuille d'un document officiel : diplôme, attestation, relevé,
// procès-verbal, convention, reçu. Un seul composant pour tous, afin qu'ils
// sortent de la même main et qu'une correction de mise en page les corrige
// tous.
//
// Rien n'y est écrit en dur : l'en-tête porte l'identité légale que
// l'établissement a renseignée, les mentions viennent du site publié, et les
// libellés du catalogue de langues. Un établissement qui n'a pas encore
// renseigné son identité légale obtient son seul nom, et le document le dit
// plutôt que d'inventer.

export interface SheetIdentity {
  /** Nom d'usage de la portée qui délivre. */
  institution: string;
  /** Raison sociale déclarée, si l'établissement l'a renseignée. */
  legalName?: string | null;
  contact?: string | null;
}

export interface SheetSignature { signer: string; at: string }

export interface SheetWords {
  number: string;
  issuedOn: string;
  signedBy: string;
  noSignature: string;
  verify: string;
  verifyCode: string;
  fingerprint: string;
  seal: string;
  qr: string;
  legal: string;
  print: string;
  noLegalIdentity: string;
}

export interface SheetProps {
  identity: SheetIdentity;
  /** Nature du document, telle que l'établissement l'a nommée. */
  kind: string;
  number: string;
  title: string;
  /** Mention d'état lorsqu'il ne s'agit pas d'un document délivré. */
  status?: ReactNode;
  issuedAt?: string | null;
  children: ReactNode;
  signatures: SheetSignature[];
  /** QR de vérification, rendu en SVG par le serveur. */
  qr?: string | null;
  url?: string | null;
  code?: string | null;
  fingerprint?: string | null;
  /** Mentions légales publiées par l'établissement. */
  legalNotice?: string | null;
  words: SheetWords;
}

// Le sceau est dessiné à partir des initiales de l'établissement : il marque la
// provenance sans prétendre à une valeur juridique que seule une signature
// donne, et aucune image n'est à déposer pour qu'un document soit présentable.
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 3)
    .map(word => [...word][0]?.toUpperCase() ?? '').join('');
}

export function DocumentSheet({
  identity, kind, number, title, status, issuedAt, children, signatures,
  qr, url, code, fingerprint, legalNotice, words,
}: SheetProps) {
  return (
    <article className="doc-sheet">
      <p className="doc-actions"><PrintAction label={words.print} /></p>
      <header className="doc-head">
        <span className="doc-seal" aria-label={words.seal} role="img">{initials(identity.institution)}</span>
        <div className="doc-issuer">
          <strong>{identity.legalName ?? identity.institution}</strong>
          {identity.legalName && <span className="doc-usual">{identity.institution}</span>}
          {identity.contact && <span className="doc-contact">{identity.contact}</span>}
          {!identity.legalName && <span className="doc-contact">{words.noLegalIdentity}</span>}
        </div>
        <p className="doc-kind">{kind}</p>
      </header>

      <div className="doc-title">
        <h1>{title}</h1>
        <p className="doc-number">{words.number} <span>{number}</span></p>
        {issuedAt && <p className="doc-date">{words.issuedOn} {issuedAt}</p>}
        {status}
      </div>

      <div className="doc-body">{children}</div>

      <section className="doc-signatures" aria-label={words.signedBy}>
        <h2>{words.signedBy}</h2>
        {signatures.length === 0 ? <p>{words.noSignature}</p> : (
          <ul>{signatures.map((item, index) => (
            <li key={index}><strong>{item.signer}</strong><span>{item.at}</span></li>
          ))}</ul>
        )}
      </section>

      {(qr || code || fingerprint) && (
        <footer className="doc-foot">
          {qr && <div className="doc-qr" role="img" aria-label={words.qr} dangerouslySetInnerHTML={{ __html: qr }} />}
          <div className="doc-proof">
            {url && <p>{words.verify} <a href={url}>{url}</a></p>}
            {code && <p>{words.verifyCode} <code>{code}</code></p>}
            {fingerprint && <p className="doc-fingerprint">{words.fingerprint} <code>{fingerprint}</code></p>}
          </div>
        </footer>
      )}

      {legalNotice && (
        <section className="doc-legal" aria-label={words.legal}>
          <h2>{words.legal}</h2>
          <p>{legalNotice}</p>
        </section>
      )}
    </article>
  );
}

// Le corps d'un document est écrit par l'établissement dans son gabarit. Il
// arrive en texte : les lignes vides séparent les paragraphes, et une ligne
// « Intitulé : valeur » devient une mention présentée en regard de son
// intitulé, comme sur un acte. Aucun balisage n'est interprété, donc aucun
// gabarit ne peut injecter de mise en forme ni de lien.
export function DocumentBody({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/).map(block => block.trim()).filter(Boolean);
  return (
    <>
      {paragraphs.map((block, index) => {
        const lines = block.split('\n').map(line => line.trim()).filter(Boolean);
        const entries = lines.map(line => {
          const at = line.indexOf(' : ');
          return at > 0 && at < 60 ? [line.slice(0, at), line.slice(at + 3)] as const : null;
        });
        if (entries.length > 0 && entries.every(entry => entry !== null)) {
          return (
            <dl className="doc-fields" key={index}>
              {entries.map((entry, row) => (
                <div key={row}><dt>{entry![0]}</dt><dd>{entry![1]}</dd></div>
              ))}
            </dl>
          );
        }
        return <p key={index}>{lines.join(' ')}</p>;
      })}
    </>
  );
}
