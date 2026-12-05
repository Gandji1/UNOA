import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { evidenceStates, exnContexts, exnOverview, kindLabels, methodLabels } from '@/lib/external/store';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.national_exams') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/examens-nationaux';
const api = '/api/v1/exn/';
const examStates: Record<string, [Key, 'warn' | 'ok' | 'muted']> = { draft: ['state.draft', 'warn'], published: ['state.published_f', 'ok'], archived: ['state.archived_f', 'muted'] };

export default async function ExamensAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await exnOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('nav.national_exams')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('nav.national_exams')}</span>}</nav>;
  if (!data) {
    const scopes = await exnContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('nav.national_exams')}</h1><p>{t('fin.pick_scope')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('exn.eyebrow')}</p><h1>Examens nationaux — {data.scope.label}</h1>
        <p>{t('exn.lead')}</p></section>
      {notice}
      <Panel title={t('exn.published')} id="informations">
        {data.exams.length === 0 ? <p>{t('exn.no_information')}</p> : (
          <Table label={t('nav.national_exams')} head={[t('assess.kind.exam'), t('exn.authority'), t('common.session'), t('exn.declarations'), t('common.state'), '']}>
            {data.exams.map(item => <tr key={item.id}><td>{item.title}</td><td>{item.authority}</td><td>{item.session_label}</td><td>{item.declarations}</td>
              <td><Badge tone={examStates[item.state][1]}>{t(examStates[item.state][0])}</Badge></td>
              <td>{data.rights.manage && item.state === 'draft' && <ActionForm inline action={api + 'publish'} back={back} hidden={{ examId: item.id }} submit={t('common.publish')} />}
                {data.rights.manage && item.state === 'published' && <ActionForm inline action={api + 'archive'} back={back} hidden={{ examId: item.id }} submit={t('act.archive')} />}</td></tr>)}
          </Table>
        )}
        {data.rights.manage && (
          <Editor summary={t('exn.new_information')}>
            <ActionForm action={api + 'exams'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('act.save_draft')}>
              <label>{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label>{t('exn.authority')}<input name="authority" required maxLength={200} /></label>
              <label>{t('common.session')}<input name="sessionLabel" required maxLength={120} /></label>
              <label>{t('exn.official_link')}<input type="url" name="officialUrl" maxLength={2000} /></label>
              <label className="studio-wide">{t('common.information')}<textarea name="description" required rows={4} maxLength={6000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('exn.documents')} id="pieces">
        {data.evidence.length === 0 ? <p>{t('exn.no_document')}</p> : data.evidence.map(item => (
          <section key={item.id} className="studio-panel">
            <h3>{item.name} — {item.exam} <Badge tone={item.state === 'verified' ? 'ok' : item.state === 'rejected' ? 'danger' : 'warn'}>{t(evidenceStates[item.state])}</Badge></h3>
            <p>{t('exn.issued_by', { kind: t(kindLabels[item.kind]) })} <strong>{item.issuing_authority}</strong>{item.document_reference ? t('exn.reference_suffix', { reference: item.document_reference }) : ''}
              {item.stated_outcome ? t('exn.outcome_suffix', { outcome: item.stated_outcome }) : ''}{item.candidate_number ? t('exn.candidate_suffix', { number: item.candidate_number }) : ''}</p>
            <p className="muted">{t('exn.deposited_line', { at: moment(item.deposited_at) })} · <a href={`${api}evidence/${item.id}`}>{item.filename}</a>{t('exn.fingerprint_suffix', { hash: item.sha256.slice(0, 16) })}</p>
            {item.checks.length > 0 && <ul>{item.checks.map(check => <li key={check.id}>{t('exn.check_line', { at: moment(check.at), step: t(evidenceStates[check.step]), verifier: check.verifier, method: t(methodLabels[check.method]), note: check.note ?? '' })}
              {check.proof && data.rights.verify && <> · <a href={`${api}proofs/${check.id}`}>{t('exn.proof')}</a></>}</li>)}</ul>}
            {data.rights.verify && !['verified', 'rejected'].includes(item.state) && (
              <form method="post" action={api + 'verify'} encType="multipart/form-data" className="studio-form">
                <Hidden values={{ return: back, evidenceId: item.id }} />
                <label>{t('exn.step')}<select name="step">{item.state === 'deposited' && <option value="in_review">{t('exn.start_verification')}</option>}<option value="verified">{t('exn.authentic')}</option><option value="rejected">{t('exn.reject')}</option></select></label>
                <label>{t('common.method')}<select name="method">{Object.entries(methodLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                <label className="studio-wide">{t('exn.finding')}<textarea name="note" required maxLength={2000} /></label>
                <label className="studio-wide">{t('exn.proof_optional')}<input type="file" name="proof" accept=".pdf,.png,.jpg,.jpeg" /></label>
                <div className="studio-wide"><button className="action" type="submit">{t('common.save')}</button></div>
              </form>
            )}
          </section>
        ))}
      </Panel>
    </main>
  );
}
