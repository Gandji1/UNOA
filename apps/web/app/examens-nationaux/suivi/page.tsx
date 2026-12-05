import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { evidenceStates, kindLabels, mySpace, publicExams } from '@/lib/external/store';
import { ActionForm, Badge, Editor, Hidden, Panel } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('mexn.title') };
}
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
      <section className="studio-heading"><p className="eyebrow">{t('exn.eyebrow')}</p><h1>{t('mexn.heading')}</h1>
        <p>{t('mexn.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {open.length > 0 && (
        <Panel title={t('mexn.declare')} id="declarer">
          <ActionForm action={api + 'declare'} back={back} submit={t('mexn.declare_submit')}>
            <label>{t('assess.kind.exam')}<select name="examId">{open.map(item => <option key={item.id} value={item.id}>{item.title} — {item.session_label} ({item.authority})</option>)}</select></label>
            <label>{t('mexn.candidate_number')}<input name="candidateNumber" maxLength={60} /></label>
            <label className="studio-wide">{t('mexn.details')}<textarea name="statement" maxLength={2000} /></label>
          </ActionForm>
        </Panel>
      )}
      {declarations.length === 0 ? <Panel title={t('mexn.my_declarations')} id="liste"><p>{t('mexn.no_declaration')}</p></Panel> : declarations.map(item => (
        <Panel key={item.id} title={`${item.title} — ${item.session_label}`} id={'p' + item.id.slice(0, 8)}>
          <p>{t('mexn.authority_prefix')} <strong>{item.authority}</strong>{item.candidate_number ? ` · candidat n° ${item.candidate_number}` : ''}
            {item.withdrawn_at && <> <Badge tone="muted">{t('mexn.withdrawn_f')}</Badge></>}</p>
          <p><strong>{t('mexn.state')}</strong> {item.status}</p>
          {item.evidence.length > 0 && <ul>{item.evidence.map(evidence => <li key={evidence.id}>{t(kindLabels[evidence.kind])} — {evidence.issuing_authority}
            {evidence.stated_outcome ? t('pexn.stated_on_document', { outcome: evidence.stated_outcome }) : ''} · <a href={`${api}evidence/${evidence.id}`}>{evidence.filename}</a>{' '}
            <Badge tone={tone(evidence.state)}>{t(evidenceStates[evidence.state])}</Badge></li>)}</ul>}
          {!item.withdrawn_at && <>
            <form method="post" action={api + 'evidence'} encType="multipart/form-data" className="studio-form">
              <Hidden values={{ return: back, participationId: item.id }} />
              <label>{t('mexn.document_kind')}<select name="kind"><option value="result">{t('mexn.transcript')}</option><option value="diploma">{t('doc.diploma')}</option></select></label>
              <label>{t('mexn.issuing_authority')}<input name="issuingAuthority" required maxLength={200} defaultValue={item.authority} /></label>
              <label>{t('mexn.document_reference')}<input name="documentReference" maxLength={120} /></label>
              <label>{t('mexn.grade_on_document')}<input name="statedOutcome" maxLength={200} /></label>
              <label className="studio-wide">{t('mexn.file')}<input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg" /></label>
              <div className="studio-wide"><button className="action" type="submit">{t('mexn.file_copy')}</button></div>
            </form>
            <ActionForm inline action={api + 'withdraw'} back={back} hidden={{ participationId: item.id }} submit={t('mexn.withdraw')} />
          </>}
          <Editor summary={t('common.history')}>
            <ul>{item.history.map((entry, index) => <li key={index}>{moment(entry.at)} — {t(eventLabels[entry.kind]) ?? entry.kind}{entry.detail ? ` (${entry.detail})` : ''}</li>)}</ul>
          </Editor>
        </Panel>
      ))}
    </main>
  );
}
