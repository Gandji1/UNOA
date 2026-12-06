import 'server-only';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { ensure, uuid } from '@/lib/shared/validation';
import type { Queryable } from '@/lib/server/db';
import { formatMinor } from '@unoa/domain/finance';
import type { Key } from '@unoa/domain/i18n';

// Les actes imprimables qui ne sont pas des documents du registre CRED :
// procès-verbal de séance, convention de stage, reçu de paiement. Ils existaient
// déjà dans leurs modules, mais seulement comme panneaux d'écran de travail :
// personne ne pouvait en sortir une pièce à remettre ou à classer.
//
// Un seul registre les décrit, pour qu'il n'y ait pas trois mises en page, trois
// contrôles d'habilitation et trois notions de signature. Chaque nature déclare
// la permission qui l'ouvre et la requête qui la lit ; la feuille de présentation
// et le contrôle d'accès sont communs. Ajouter un acte, c'est ajouter une ligne,
// pas une page.

export type ActKind = 'pv' | 'convention' | 'recu';

export const actKinds: Record<ActKind, Key> = {
  pv: 'act.kind.pv', convention: 'act.kind.convention', recu: 'act.kind.recu',
};

export interface Act {
  kind: ActKind;
  /** Portée qui délivre l'acte : elle porte l'identité légale imprimée. */
  scope_id: string;
  institution: string;
  legal_name: string | null;
  contact: string | null;
  legal_notice: string | null;
  number: string;
  subject: string;
  body: string;
  issued_at: Date | null;
  fingerprint: string | null;
  signatures: { signer: string | null; at: string }[];
  /** Mentions composées par la plateforme, à traduire par la page. */
  fields?: { key: Key; value: string }[];
  /** Personne dont l'acte est la pièce : elle le lit sans habilitation. */
  holder_id?: string | null;
}

interface Shape {
  permission: string;
  /** Lit l'acte, ou rien si l'identifiant ne désigne aucun acte lisible. */
  read: (store: Queryable, id: string, locale: string) => Promise<Omit<Act, 'kind'> | undefined>;
}

// Les mentions légales et l'identité de l'émetteur sont lues de la même façon
// pour tous les actes et pour les documents du registre : un seul fragment, donc
// une seule vérité sur « qui délivre ».
const issuer = `scope.label AS institution, scope.legal_name, scope.contact,
  (SELECT published.legal_notice FROM unoa.site
     JOIN unoa.site_text AS published ON published.site_id = site.id AND published.state = 'published'
       AND published.language = site.default_language
     WHERE site.scope_id = scope.id LIMIT 1) AS legal_notice`;

const shapes: Record<ActKind, Shape> = {
  // Procès-verbal : il n'est imprimable que signé, car un brouillon de PV n'a
  // pas de valeur et ne doit pas circuler sous la forme d'un acte.
  pv: {
    permission: 'gov.read',
    read: async (store, id) => {
      const { rows: [row] } = await store.query<Omit<Act, 'kind'>>(`SELECT meeting.scope_id, ${issuer},
          to_char(meeting.scheduled_at, 'YYYYMMDD') || '-' || left(meeting.id::text, 8) AS number,
          council.name || ' — ' || meeting.title AS subject,
          minutes.body, minutes.signed_at AS issued_at, NULL::text AS fingerprint, NULL::uuid AS holder_id,
          jsonb_build_array(jsonb_build_object('signer', signer.display_name, 'at', minutes.signed_at)) AS signatures
        FROM unoa.meeting_minutes AS minutes
        JOIN unoa.meeting ON meeting.id = minutes.meeting_id
        JOIN unoa.council ON council.id = meeting.council_id
        JOIN unoa.scope ON scope.id = meeting.scope_id
        JOIN unoa.account AS signer ON signer.id = minutes.signed_by
        WHERE minutes.meeting_id = $1 AND minutes.signed_at IS NOT NULL`, [uuid(id)]);
      return row;
    },
  },
  // Convention de stage : le texte imprimé est celui qui a été scellé, et les
  // signatures sont celles des trois parties, dans l'ordre où elles ont signé.
  convention: {
    permission: 'stg.read',
    read: async (store, id) => {
      const { rows: [row] } = await store.query<Omit<Act, 'kind'>>(`SELECT internship.scope_id, ${issuer},
          left(internship.id::text, 8) AS number, internship.title || ' — ' || company.name AS subject,
          internship.agreement AS body, internship.created_at AS issued_at, internship.agreement_sha256 AS fingerprint,
          internship.student_id AS holder_id,
          coalesce((SELECT jsonb_agg(jsonb_build_object('signer', party.display_name, 'at', signature.signed_at) ORDER BY signature.signed_at)
            FROM unoa.internship_signature AS signature JOIN unoa.account AS party ON party.id = signature.account_id
            WHERE signature.internship_id = internship.id), '[]') AS signatures
        FROM unoa.internship
        JOIN unoa.company ON company.id = internship.company_id
        JOIN unoa.scope ON scope.id = internship.scope_id
        WHERE internship.id = $1 AND internship.agreement IS NOT NULL`, [uuid(id)]);
      return row;
    },
  },
  // Reçu : il n'existe qu'une fois le paiement confirmé par le prestataire ; son
  // corps est composé ici à partir des montants réels, et non d'un gabarit, pour
  // qu'un reçu ne puisse jamais afficher autre chose que ce qui a été encaissé.
  recu: {
    permission: 'fin.read',
    read: async (store, id, locale) => {
      const { rows: [row] } = await store.query<Omit<Act, 'kind' | 'body'> & {
        amount_minor: string; currency: string; payer: string | null; invoice: string; provider: string;
        provider_ref: string;
      }>(`SELECT receipt.institution_id AS scope_id, ${issuer},
          receipt.number, invoice.number AS invoice, receipt.issued_at, receipt.sha256 AS fingerprint,
          payment.account_id AS holder_id, payment.provider_ref,
          payment.amount_minor, payment.currency, payment.provider, payer.display_name AS payer,
          coalesce(payer.display_name, '') AS subject, '[]'::jsonb AS signatures
        FROM unoa.receipt
        JOIN unoa.payment ON payment.id = receipt.payment_id
        JOIN unoa.invoice ON invoice.id = payment.invoice_id
        JOIN unoa.scope ON scope.id = receipt.institution_id
        LEFT JOIN unoa.account AS payer ON payer.id = payment.account_id
        WHERE receipt.id = $1`, [uuid(id)]);
      if (!row) return undefined;
      const amount = formatMinor(Number(row.amount_minor), row.currency, locale);
      return {
        ...row,
        subject: amount,
        body: '',
        fields: [
          { key: 'act.receipt.payer' as Key, value: row.payer ?? '—' },
          { key: 'act.receipt.invoice' as Key, value: row.invoice },
          { key: 'act.receipt.amount' as Key, value: amount },
          { key: 'act.receipt.provider' as Key, value: row.provider },
          { key: 'act.receipt.reference' as Key, value: row.provider_ref },
        ],
      };
    },
  },
};

export function isActKind(value: unknown): value is ActKind {
  return typeof value === 'string' && value in shapes;
}

// Lecture d'un acte : la nature choisit la requête, et l'habilitation est
// vérifiée sur la portée que l'acte déclare, jamais sur celle demandée par
// l'appelant. La personne dont l'acte est la pièce — le payeur d'un reçu, le
// stagiaire d'une convention — le lit sans habilitation : c'est la sienne. Un
// acte illisible et un acte inexistant répondent la même chose, pour ne pas
// révéler l'existence d'une pièce à qui n'y a pas droit.
export async function act(settings: IamSettings, actor: string, kind: ActKind, id: string, locale: string): Promise<Act> {
  const shape = shapes[kind];
  const store = database(settings);
  const row = await shape.read(store, id, locale);
  ensure(row, 404, 'Acte introuvable');
  if (row.holder_id !== actor) {
    const { rows: [allowed] } = await store.query<{ granted: boolean }>(
      'SELECT unoa.has_scope_permission($1, $2, $3) AS granted', [actor, shape.permission, row.scope_id]);
    ensure(allowed?.granted, 404, 'Acte introuvable');
  }
  return { ...row, kind };
}

// Un acte en texte simple, pour le téléchargement et l'archivage. Il est composé
// à partir du même acte que la feuille imprimable : un reçu téléchargé ne peut
// donc pas dire autre chose que le reçu affiché, et ses intitulés viennent du
// catalogue de langues comme partout ailleurs.
export function actToText(piece: Act, t: (key: Key) => string) {
  const lines = [t(actKinds[piece.kind]), piece.legal_name ?? piece.institution, '',
    `${t('doc.number')} : ${piece.number}`];
  for (const entry of piece.fields ?? []) lines.push(`${t(entry.key)} : ${entry.value}`);
  if (piece.body) lines.push('', piece.body);
  if (piece.fingerprint) lines.push('', `${t('doc.fingerprint')} ${piece.fingerprint}`);
  return lines.join('\n');
}
