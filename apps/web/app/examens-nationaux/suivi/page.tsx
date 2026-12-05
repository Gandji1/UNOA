import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { evidenceStates, kindLabels, mySpace, publicExams } from '@/lib/external/store';
import { ActionForm, Badge, Editor, Hidden, Panel } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export const metadata: Metadata = { title: 'Mon suivi des examens nationaux' };
export const dynamic = 'force-dynamic';

const api = '/api/v1/exn/';
const back = '/examens-nationaux/suivi';
const eventLabels: Record<string, Key> = { declared: 'exn.event.declared', withdrawn: 'exn.event.withdrawn', evidence_deposited: 'exn.event.filed',
  evidence_in_review: 'exn.event.checking', evidence_verified: 'exn.event.verified', evidence_rejected: 'exn.event.rejected' };
const tone = (state: string) => state === 'verified' ? 'ok' : state === 'rejected' ? 'danger' : 'warn';

export default async function Suivi({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const [declarations, exams] = await Promise.all([mySpace(settings, actor), publicExams(iamSettings()!, null)]);
  const open = exams.filter(exam => !declarations.some(item => item.exam_id === exam.id && !item.withdrawn_at));
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('nav.national_exams')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">Suivi documentaire</p><h1>Mes examens nationaux</h1>
        <p>Déclaration volontaire, dépôt de la copie officielle (relevé ou diplôme délivré par l’autorité) et état de sa vérification.
          Sans document vérifié, aucun résultat n’est présumé.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {open.length > 0 && (
        <Panel title="Déclarer une participation" id="declarer">
          <ActionForm action={api + 'declare'} back={back} submit="Déclarer ma participation">
            <label>{t('assess.kind.exam')}<select name="examId">{open.map(item => <option key={item.id} value={item.id}>{item.title} — {item.session_label} ({item.authority})</option>)}</select></label>
            <label>Numéro de candidat (facultatif)<input name="candidateNumber" maxLength={60} /></label>
            <label className="studio-wide">Précisions (facultatif)<textarea name="statement" maxLength={2000} /></label>
          </ActionForm>
        </Panel>
      )}
      {declarations.length === 0 ? <Panel title="Mes déclarations" id="liste"><p>Aucune déclaration.</p></Panel> : declarations.map(item => (
        <Panel key={item.id} title={`${item.title} — ${item.session_label}`} id={'p' + item.id.slice(0, 8)}>
          <p>Autorité organisatrice : <strong>{item.authority}</strong>{item.candidate_number ? ` · candidat n° ${item.candidate_number}` : ''}
            {item.withdrawn_at && <> <Badge tone="muted">retirée</Badge></>}</p>
          <p><strong>État :</strong> {item.status}</p>
          {item.evidence.length > 0 && <ul>{item.evidence.map(evidence => <li key={evidence.id}>{kindLabels[evidence.kind]} — {evidence.issuing_authority}
            {evidence.stated_outcome ? ` · mention portée sur le document : « ${evidence.stated_outcome} »` : ''} · <a href={`${api}evidence/${evidence.id}`}>{evidence.filename}</a>{' '}
            <Badge tone={tone(evidence.state)}>{evidenceStates[evidence.state]}</Badge></li>)}</ul>}
          {!item.withdrawn_at && <>
            <form method="post" action={api + 'evidence'} encType="multipart/form-data" className="studio-form">
              <Hidden values={{ return: back, participationId: item.id }} />
              <label>Type de pièce<select name="kind"><option value="result">Relevé ou attestation de résultat</option><option value="diploma">{t('doc.diploma')}</option></select></label>
              <label>Autorité émettrice<input name="issuingAuthority" required maxLength={200} defaultValue={item.authority} /></label>
              <label>Référence du document<input name="documentReference" maxLength={120} /></label>
              <label>Mention portée sur le document<input name="statedOutcome" maxLength={200} /></label>
              <label className="studio-wide">Fichier (PDF, PNG ou JPG)<input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg" /></label>
              <div className="studio-wide"><button className="action" type="submit">Déposer la copie officielle</button></div>
            </form>
            <ActionForm inline action={api + 'withdraw'} back={back} hidden={{ participationId: item.id }} submit="Retirer ma déclaration" />
          </>}
          <Editor summary={t('common.history')}>
            <ul>{item.history.map((entry, index) => <li key={index}>{moment(entry.at)} — {t(eventLabels[entry.kind]) ?? entry.kind}{entry.detail ? ` (${entry.detail})` : ''}</li>)}</ul>
          </Editor>
        </Panel>
      ))}
    </main>
  );
}
