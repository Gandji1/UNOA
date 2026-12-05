import type { Metadata } from 'next';
import { juryDetails, outcomeLabels, sessionLabels } from '@/lib/grades/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../../forms';
import { learner, refusedAs } from '../../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('thes.jury') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/grd/';
const states: Record<string, [Key, 'ok' | 'warn' | 'info']> = { constituted: ['state.constituted_m', 'warn'], deliberated: ['jury.deliberated_signatures', 'info'], published: ['state.published_m', 'ok'] };

export default async function Jury({ searchParams }: { searchParams: Promise<{ id?: string; error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = search.id ? await juryDetails(settings, actor, search.id).catch(refusedAs(null)) : null;
  if (!data) {
    return (
      <main id="contenu" className="studio">
        <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration/notes">{t('marks.title')}</a> › <span aria-current="page">{t('thes.jury')}</span></nav>
        <section className="studio-heading"><h1>{t('thes.jury')}</h1></section>
        <p className="studio-notice" role="alert">{t('jury.not_found')}</p>
      </main>
    );
  }
  const { jury } = data;
  const back = `/administration/notes/jury?id=${jury.id}`;
  const hidden = { juryId: jury.id };
  const isPresident = data.member?.role === 'president';
  const signed = (id: string) => data.signatures.some(item => item.account_id === id && item.sha256 === jury.minutes_sha256);
  const unit = (id: string) => data.units.find(item => item.id === id);
  const current = data.decisions.filter(item => !item.superseded);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <a href={`/administration/notes?scope=${jury.scope_id}`}>{t('marks.title')}</a> › <span aria-current="page">{jury.label}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{data.cohort} · {data.period} · {t(sessionLabels[jury.session])}</p><h1>{jury.label}</h1>
        <p><Badge tone={states[jury.state][1]}>{t(states[jury.state][0])}</Badge> {t('jury.rule_line', { policy: data.policy.label, quorum: jury.quorum, at: moment(jury.publish_at) })}</p></section>
      <Notice t={t} error={search.error} message={search.message} />

      <Panel title={t('jury.composition')} id="membres">
        <Table label={t('jury.members')} head={[t('common.member'), t('common.role'), t('attendance.one'), t('jury.minutes_signature'), '']}>
          {data.members.map(item => <tr key={item.account_id}><td>{item.name}</td><td>{item.role === 'president' ? t('office.chair') : t('common.member')}</td>
            <td>{item.present === null ? '—' : item.present ? t('attendance.present') : t('attendance.absent')}</td><td>{item.present ? (signed(item.account_id) ? <Badge tone="ok">{t('jury.signed_lc')}</Badge> : <Badge tone="warn">{t('jury.signature_awaited')}</Badge>) : '—'}</td>
            <td>{data.rights?.jury && jury.state === 'constituted' && <ActionForm inline action={api + 'remove-member'} back={back} hidden={{ ...hidden, accountId: item.account_id }} submit={t('common.remove')} />}</td></tr>)}
        </Table>
        {data.rights?.jury && jury.state === 'constituted' && (
          <ActionForm inline action={api + 'members'} back={back} hidden={hidden} submit={t('jury.add_member')}>
            <label>{t('common.person')}<select name="accountId">{data.candidates.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id.slice(0, 8)}</option>)}</select></label>
            <label>{t('common.role')}<select name="role"><option value="member">{t('common.member')}</option><option value="president">{t('office.chair')}</option></select></label>
          </ActionForm>
        )}
        {data.rights?.jury && jury.state !== 'published' && (
          <ActionForm inline action={api + 'calendar'} back={back} hidden={hidden} submit={t('jury.change_publication')}>
            <label>{t('jury.publication_utc')}<input type="datetime-local" name="publishAt" required /></label>
          </ActionForm>
        )}
      </Panel>

      {isPresident && jury.state === 'constituted' && (
        <Panel title={t('jury.deliberation')} id="deliberer">
          <p className="studio-help">{t('jury.decisions_help')}</p>
          <ActionForm action={api + 'deliberate'} back={back} hidden={hidden} submit={t('jury.deliberate')}>
            <fieldset className="studio-wide"><legend>{t('jury.members_present')}</legend>
              {data.members.map(item => <label key={item.account_id} className="studio-check"><input type="checkbox" name="present" value={item.account_id} defaultChecked={item.account_id === actor} /> {item.name}</label>)}</fieldset>
            <label className="studio-wide">{t('jury.observations')}<textarea name="minutes" maxLength={8000} /></label>
          </ActionForm>
        </Panel>
      )}

      {jury.minutes && (
        <Panel title={t('jury.minutes')} id="pv" actions={<a className="secondary" href={`${api}jury-minutes/${jury.id}`}>{t('jury.download_minutes')}</a>}>
          <pre className="minutes">{jury.minutes}</pre>
          <p className="muted">{t('jury.fingerprint')} <code>{jury.minutes_sha256}</code></p>
          <div className="studio-actions">
            {data.member?.present && jury.state === 'deliberated' && !signed(actor) && <ActionForm inline action={api + 'sign'} back={back} hidden={hidden} submit={t('jury.sign_minutes')} />}
            {isPresident && jury.state === 'deliberated' && <ActionForm inline action={api + 'publish'} back={back} hidden={hidden} submit={t('jury.publish_results')} />}
          </div>
        </Panel>
      )}

      {data.decisions.length > 0 && (
        <Panel title={t('marks.decisions')} id="decisions">
          <Table label={t('jury.decisions')} head={[t('role.student'), t('jury.average'), t('common.outcome'), t('scol.credits'), t('scol.units'), '']}>
            {data.decisions.map(item => <tr key={item.id}><td>{item.name}<br /><span className="muted">{item.matricule}</span></td><td>{item.average ?? '—'}</td>
              <td>{t(outcomeLabels[item.outcome as keyof typeof outcomeLabels])}</td><td>{Number(item.credits)}</td>
              <td>{item.units.map(row => `${unit(row.unitId)?.code ?? '?'} ${row.mark ?? '—'}${row.compensated ? (' ' + t('jury.compensated')) : row.passed ? '' : (' ' + t('jury.not_passed'))}`).join(' · ')}</td>
              <td>{item.superseded ? <Badge tone="muted">{t('jury.superseded_by_amendment')}</Badge> : item.amends ? <Badge tone="info">avenant</Badge> : null}</td></tr>)}
          </Table>
        </Panel>
      )}

      {(data.appeals.length > 0 || data.rectifications.length > 0) && (
        <Panel title={t('jury.appeals')} id="avenants">
          <ul>{data.appeals.map(item => <li key={item.id}>{item.name} : {item.reason} — {item.state === 'filed' ? t('jury.to_examine_lc') : item.state === 'upheld' ? t('appeal.upheld') : t('appeal.dismissed')}{item.response ? ' · ' + item.response : ''}</li>)}</ul>
          <ul>{data.rectifications.map(item => <li key={item.id}>{t('jury.rectification_line', { at: moment(item.created_at), name: item.name ?? '', reason: item.reason ?? '' })}</li>)}</ul>
        </Panel>
      )}

      {isPresident && jury.state !== 'constituted' && current.length > 0 && (
        <Panel title={t('marks.correct_by_amendment')} id="rectifier">
          <Editor summary={t('jury.correct_result')}>
            <ActionForm action={api + 'rectify'} back={back} hidden={hidden} submit={t('jury.issue_amendment')}>
              <label>{t('role.student')}<select name="registrationId">{current.map(item => <option key={item.registration_id} value={item.registration_id}>{item.name} · {item.matricule}</option>)}</select></label>
              <label>{t('jury.upheld_appeal_optional')}<select name="appealId"><option value="">—</option>
                {data.appeals.filter(item => item.state === 'upheld').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              {data.units.map(item => <label key={item.id}>{item.code} — nouvelle note<input name={`m.${item.id}`} inputMode="decimal" /></label>)}
              <label className="studio-wide">{t('common.reason')}<textarea name="reason" required maxLength={4000} /></label>
            </ActionForm>
          </Editor>
        </Panel>
      )}
    </main>
  );
}
