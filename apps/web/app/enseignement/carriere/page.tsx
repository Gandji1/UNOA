import type { Metadata } from 'next';
import { teacherSpace, functionLabels } from '@/lib/teachers/store';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('tfile.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/tea/';
const back = '/enseignement/carriere';
const states: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info' | 'danger']> = {
  draft: ['state.draft', 'warn'], submitted: ['state.filed_f', 'info'], review: ['state.under_expertise', 'info'], decided: ['state.decided_f', 'ok'], withdrawn: ['state.withdrawn_f', 'muted'],
};
const contractStates: Record<string, Key> = { draft: 'state.to_sign', signed: 'state.signed_m', suspended: 'state.suspended_m', ended: 'state.ended_m' };

export default async function Carriere({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await teacherSpace(settings, actor);
  const profile = data.profile as Record<string, string | null> | null;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <a href="/enseignement">{t('teach.title')}</a> › <span aria-current="page">{t('tfile.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('teach.eyebrow')}</p><h1>{t('tfile.title')}</h1>
        <p>{t('tfile.lead')} <a href="/enseignement">{t('tfile.teacher_studio')}</a>.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title={t('tfile.my_profile')} id="profil">
        <ActionForm action={api + 'profile'} back={back} submit={t('tfile.save_profile')}>
          <label>{t('common.title')}<input name="title" maxLength={120} defaultValue={profile?.title ?? ''} placeholder={t('tfile.title_hint')} /></label>
          <label>{t('tfile.discipline')}<input name="discipline" required maxLength={200} defaultValue={profile?.discipline ?? ''} /></label>
          <label className="studio-wide">{t('tfile.record')}<textarea name="biography" maxLength={4000} defaultValue={profile?.biography ?? ''} /></label>
          <label className="studio-wide">{t('tfile.publications')}<textarea name="publications" maxLength={8000} defaultValue={profile?.publications ?? ''} /></label>
          <label className="studio-wide">{t('tfile.availability')}<input name="availability" maxLength={1000} defaultValue={profile?.availability ?? ''} /></label>
        </ActionForm>
      </Panel>
      <Panel title={t('tfile.calls')} id="appels">
        {data.openings.length === 0 ? <p>{t('tfile.no_call')}</p> : (
          <ul className="program-grid">{data.openings.map(item => (
            <li key={item.id} className="program-card"><p className="eyebrow">{item.scope_label} · {item.level}{item.region ? ' · ' + item.region : ''}</p>
              <h3>{item.title}</h3><p className="muted">{t('tfile.closes_on', { discipline: item.discipline, at: moment(item.closes_at) })}</p><p>{item.description}</p>
              <ActionForm action={api + 'apply'} back={back} hidden={{ openingId: item.id }} submit={t('act.apply')}>
                <label className="studio-wide">{t('tfile.proposed_course')}<input name="courseTitle" required maxLength={200} /></label>
              </ActionForm></li>
          ))}</ul>
        )}
        {data.openings[0] && (
          <Editor summary={t('tfile.unsolicited')}>
            <ActionForm action={api + 'apply'} back={back} submit={t('tfile.create_application')}>
              <label>{t('tfile.institution_or_unit')}<select name="scopeId">{[...new Map(data.openings.map(item => [item.scope_id, item.scope_label])).entries()].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label>{t('tfile.proposed_course')}<input name="courseTitle" required maxLength={200} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
      <Panel title={t('tfile.my_applications')} id="candidatures">
        {data.applications.length === 0 ? <p>{t('empty.no_application')}</p> : data.applications.map(item => (
          <section key={item.id} className="studio-panel">
            <h3>{item.course_title} <Badge tone={states[item.state][1]}>{t(states[item.state][0])}</Badge>
              {item.decision && <Badge tone={item.decision === 'accepted' ? 'ok' : 'danger'}>{item.decision === 'accepted' ? t('tfile.shortlisted_f') : t('tfile.not_shortlisted_f')}</Badge>}</h3>
            <p className="muted">{item.opening_title ?? t('tfile.unsolicited_short')} · {item.scope_label}{item.decision_reason ? ' · ' + item.decision_reason : ''}</p>
            {item.state === 'draft' && <>
              <ActionForm action={api + 'proposal'} back={back} hidden={{ applicationId: item.id }} submit={t('tfile.save_proposal')}>
                <label className="studio-wide">{t('tfile.proposed_course')}<input name="courseTitle" required maxLength={200} defaultValue={item.course_title} /></label>
                <label className="studio-wide">{t('tfile.syllabus')}<textarea name="syllabus" rows={6} maxLength={12000} /></label>
                <label className="studio-wide">{t('tfile.teaching_proposal')}<textarea name="pedagogy" rows={4} maxLength={6000} /></label>
              </ActionForm>
              <form method="post" action={api + 'documents'} encType="multipart/form-data" className="studio-inline">
                <Hidden values={{ return: back, applicationId: item.id }} />
                <select name="kind" aria-label={t('common.piece')}><option value="diploma">{t('doc.diploma')}</option><option value="cv">CV</option><option value="reference">{t('common.reference')}</option><option value="publication">{t('common.publication')}</option></select>
                <input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg" aria-label={t('common.file')} />
                <button className="secondary" type="submit">{t('tfile.file_document')}</button>
              </form>
              <div className="studio-actions">
                <ActionForm inline action={api + 'submit'} back={back} hidden={{ applicationId: item.id }} submit={t('tfile.file_application')} />
                <ActionForm inline action={api + 'withdraw'} back={back} hidden={{ applicationId: item.id }} submit={t('common.remove')} />
              </div>
            </>}
          </section>
        ))}
      </Panel>
      <Panel title={t('tfile.my_contracts')} id="contrats">
        {data.contracts.length === 0 ? <p>{t('empty.no_contract')}</p> : (
          <Table label={t('tfile.contracts')} head={[t('scope.level.institution'), t('common.office'), t('common.period'), t('staff.hours'), t('tfile.pay'), t('common.state'), '']}>
            {data.contracts.map(item => <tr key={item.id}><td>{item.scope_label}</td><td>{t(functionLabels[item.function])}</td><td>{item.starts_on} → {item.ends_on}</td>
              <td>{Number(item.hours)}</td><td>{(Number(item.hours) * Number(item.hourly_rate)).toFixed(2)} {item.currency}</td>
              <td>{t(contractStates[item.state])}{item.state === 'draft' && <p className="muted">{t('tfile.signature_state', { teacher: item.teacher_signed_at ? t('staff.signed_lc') : t('firm.to_sign'), institution: item.institution_signed_at ? t('staff.signed_lc') : t('common.awaiting') })}</p>}</td>
              <td>{item.state === 'draft' && !item.teacher_signed_at && <ActionForm inline action={api + 'my-sign'} back={back} hidden={{ contractId: item.id }} submit={t('tfile.sign_contract')} />}</td></tr>)}
          </Table>
        )}
      </Panel>
      <Panel title={t('tfile.assignments')} id="affectations">
        {data.assignments.length === 0 ? <p>{t('tfile.no_assignment')}</p> : <ul>{data.assignments.map(item => (
          <li key={item.id}><strong>{item.course}</strong> · {item.offering} · {t(functionLabels[item.function])} · {Number(item.hours)} h {item.state === 'ended' && <Badge tone="muted">{t('tfile.finished_f')}</Badge>}
            <ul>{item.obligations.map(obligation => <li key={obligation.id}>{t('tfile.obligation_line', { label: obligation.label, due: obligation.due_on })} {obligation.done_at ? <Badge tone="ok">{t('tfile.done_m')}</Badge>
              : <ActionForm inline action={api + 'obligation-done'} back={back} hidden={{ obligationId: obligation.id }} submit={t('tfile.mark_done')} />}</li>)}</ul></li>
        ))}</ul>}
      </Panel>
    </main>
  );
}
