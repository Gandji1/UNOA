import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { admissionsContexts, admissionsOverview, applicationView, decisions, roundDetails } from '@/lib/admissions/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { applicationStates, decisionLabels, documentStates } from '../../candidature/labels';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('adm.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/admissions';
const api = '/api/v1/admissions/';
const roundStates: Record<string, [Key, 'ok' | 'warn' | 'muted']> = { draft: ['state.draft', 'warn'], open: ['state.open_f', 'ok'], closed: ['state.closed_f', 'muted'] };
async function State({ state }: { state: string }) {
  const { t } = await speak();
  const known = applicationStates[state];
  return <Badge tone={known ? known[1] : 'muted'}>{known ? t(known[0]) : state}</Badge>;
}
const recommendations: Record<string, Key> = { favourable: 'state.favourable', reserved: 'state.reserved', unfavourable: 'state.unfavourable' };

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Admissions({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const denied = <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('adm.title')}</h1>{notice}
    <p>{t('common.item_denied')}</p><p><a href={path}>{t('adm.back')}</a></p></section></main>;
  const crumbs = (...parts: [string, string?][]) => (
    <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <a href={path}>{t('adm.title')}</a>
      {parts.map(([label, href], index) => <span key={index}> › {href ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}</span>)}</nav>
  );

  // ------------------------------------------------------------ application
  const applicationId = field(search.application);
  if (scopeIdFormat.test(applicationId)) {
    const view = await applicationView(settings, actor, applicationId).catch(refused);
    if (!view || !view.staff) return denied;
    const { application, round, rights } = view;
    const back = `${path}?application=${application.id}`;
    const action = `${api}applications/${application.id}/`;
    const open = ['submitted', 'review'].includes(application.state);
    return (
      <main id="contenu" className="studio">
        {crumbs([round.label, `${path}?round=${round.id}`], [application.receipt ?? t('adm.file')])}
        <section className="studio-heading"><p className="eyebrow">{round.program_code} · {round.label}</p>
          <h1>{t('adm.file_number', { receipt: application.receipt ?? '' })}</h1>
          <p><State state={application.state} />{application.decision && <Badge tone="info">{t(decisionLabels[application.decision])}</Badge>}
            <span className="muted">{t('adm.filed_on', { at: moment(application.submitted_at), revision: application.revision })}</span></p></section>
        {notice}
        <Panel title={t('adm.answers')} id="reponses">
          <section className="facts">{round.form.map(item => <div key={item.key}><span>{item.label}</span><strong>{application.answers[item.key] || '—'}</strong></div>)}</section>
        </Panel>
        <Panel title={t('adm.document_check')} id="pieces">
          <Table label={t('common.pieces')} head={[t('common.piece'), t('common.file'), t('adm.fingerprint'), t('common.state'), t('adm.check')]}>
            {view.documents.map(doc => (
              <tr key={doc.id}>
                <td>{round.documents.find(rule => rule.key === doc.document_key)?.label ?? doc.document_key}</td>
                <td><a href={`/api/v1/admissions-documents/${doc.id}`}>{doc.filename}</a> ({Math.ceil(doc.size_bytes / 1024)} Ko)</td>
                <td><code>{doc.sha256.slice(0, 16)}…</code></td>
                <td><Badge tone={documentStates[doc.state][1]}>{t(documentStates[doc.state][0])}</Badge>{doc.note && <span className="muted"> {doc.note}</span>}</td>
                <td>{rights?.review && (
                  <ActionForm inline action={action + 'document'} back={back} hidden={{ documentId: doc.id }} submit={t('common.save')}>
                    <select name="state" aria-label={t('adm.check')}><option value="verified">{t('state.verified_f')}</option><option value="rejected">{t('state.rejected_f')}</option></select>
                    <input name="note" aria-label={t('common.observation')} placeholder={t('common.observation')} maxLength={500} />
                  </ActionForm>
                )}</td>
              </tr>
            ))}
          </Table>
          {view.history.length > 0 && <p className="muted">{t('adm.kept_revisions', { count: view.history.length })}</p>}
        </Panel>
        <Panel title={t('adm.examination')} id="instruction">
          {view.reviews.length === 0 ? <p>{t('empty.no_opinion')}</p> : (
            <Table label={t('adm.opinion')} head={[t('common.nature'), t('adm.score'), t('adm.opinion'), t('common.observation'), t('common.date')]}>
              {view.reviews.map(item => (
                <tr key={item.id}><td>{item.kind === 'academic' ? t('adm.academic') : t('adm.administrative')}</td>
                  <td>{item.score === null ? '—' : Number(item.score).toFixed(1) + ' / 100'}</td>
                  <td>{t(recommendations[item.recommendation])}</td><td>{item.note}</td><td>{moment(item.created_at)}</td></tr>
              ))}
            </Table>
          )}
          {rights?.review && open && <>
            <Editor summary={t('adm.administrative_examination')}>
              <ActionForm action={action + 'review'} back={back} hidden={{ kind: 'administrative' }} submit={t('adm.save_opinion')}>
                <label>{t('adm.opinion')}<select name="recommendation"><option value="favourable">{t('state.favourable')}</option><option value="reserved">{t('state.reserved')}</option><option value="unfavourable">{t('state.unfavourable')}</option></select></label>
                <label className="studio-wide">{t('common.observation')}<textarea name="note" required maxLength={2000} /></label>
              </ActionForm>
            </Editor>
            {round.criteria.length > 0 && <Editor summary={t('adm.academic_scoring')}>
              <ActionForm action={action + 'review'} back={back} hidden={{ kind: 'academic' }} submit={t('adm.save_scoring')}>
                {round.criteria.map(item => <label key={item.key}>{item.label} (/{item.max}, poids {item.weight})
                  <input type="number" name={'score_' + item.key} min={0} max={item.max} step="0.25" required /></label>)}
                <label>{t('adm.opinion')}<select name="recommendation"><option value="favourable">{t('state.favourable')}</option><option value="reserved">{t('state.reserved')}</option><option value="unfavourable">{t('state.unfavourable')}</option></select></label>
                <label className="studio-wide">{t('common.observation')}<textarea name="note" required maxLength={2000} /></label>
              </ActionForm>
            </Editor>}
            <Editor summary={t('adm.request_more')}>
              <ActionForm action={action + 'request'} back={back} submit={t('adm.send_request')}>
                <label className="studio-wide">{t('adm.request')}<textarea name="message" required maxLength={2000} /></label>
              </ActionForm>
            </Editor>
            <Editor summary={t('adm.summon')}>
              <ActionForm action={action + 'interview'} back={back} submit={t('adm.summon_short')}>
                <label>{t('common.nature')}<input name="kind" required maxLength={120} /></label>
                <label>{t('common.datetime_utc')}<input name="scheduledAt" type="datetime-local" required /></label>
                <label className="studio-wide">{t('adm.place_or_link')}<input name="place" required maxLength={500} /></label>
              </ActionForm>
            </Editor>
          </>}
          {view.requests.length > 0 && <ul>{view.requests.map(item => <li key={item.id}>{moment(item.requested_at)} — {item.message} {item.answered_at ? t('adm.handled') : t('adm.awaiting_answer')}</li>)}</ul>}
          {view.interviews.length > 0 && <ul>{view.interviews.map(item => <li key={item.id}>{item.kind} — {moment(item.scheduled_at)} — {item.place}</li>)}</ul>}
        </Panel>
        <Panel title={t('appl.decision')} id="decision">
          {view.decisions.length > 0 && <ul>{view.decisions.map(item => <li key={item.id}><strong>{t(decisionLabels[item.decision])}</strong> — {moment(item.decided_at)} — {item.reason}{item.conditions && ' · Conditions : ' + item.conditions}</li>)}</ul>}
          {rights?.decide && open && (
            <ActionForm action={action + 'decide'} back={back} submit={t('appl.decide')} confirm={t('adm.decision_help')}>
              <label>{t('appl.decision')}<select name="decision">{decisions.map(item => <option key={item} value={item}>{t(decisionLabels[item])}</option>)}</select></label>
              <label className="studio-wide">{t('common.reason')}<textarea name="reason" required maxLength={2000} /></label>
              <label className="studio-wide">{t('adm.conditions')}<textarea name="conditions" maxLength={2000} /></label>
            </ActionForm>
          )}
        </Panel>
        {view.appeals.length > 0 && <Panel title={t('appl.appeal')} id="recours">
          <ul>{view.appeals.map(item => <li key={item.id}>{moment(item.filed_at)} — {item.reason} — {item.state}{item.ruling && ' : ' + item.ruling}</li>)}</ul>
          {rights?.appeal && view.appeals.some(item => item.state === 'submitted') && (
            <ActionForm action={action + 'rule'} back={back} submit={t('act.decide')} confirm={t('adm.appeal_help')}>
              <label>{t('appl.decision')}<select name="ruling"><option value="upheld">{t('act.uphold')}</option><option value="granted">{t('adm.uphold_appeal')}</option></select></label>
              <label className="studio-wide">{t('common.reason')}<textarea name="note" required maxLength={2000} /></label>
            </ActionForm>
          )}
        </Panel>}
      </main>
    );
  }

  // ------------------------------------------------------------------ round
  const roundId = field(search.round);
  if (scopeIdFormat.test(roundId)) {
    const filter = field(search.state);
    const data = await roundDetails(settings, actor, roundId, filter in applicationStates ? filter : undefined).catch(refused);
    if (!data) return denied;
    const { round, rights, applications } = data;
    const back = `${path}?round=${round.id}`;
    return (
      <main id="contenu" className="studio">
        {crumbs([round.owner_label, `${path}?scope=${round.owner_scope_id}`], [round.label])}
        <section className="studio-heading"><p className="eyebrow">{round.program_code} · {round.program_title}</p><h1>{round.label}</h1>
          <p><Badge tone={roundStates[round.state][1]}>{t(roundStates[round.state][0])}</Badge>
            <span className="muted"> {moment(round.opens_at)} → {moment(round.closes_at)}</span></p></section>
        {notice}
        {rights?.manage && <div className="studio-actions">
          {round.state === 'draft' && <ActionForm inline action={`${api}rounds/${round.id}/open`} back={back} submit={t('adm.open_campaign')} />}
          {round.state === 'open' && <ActionForm inline action={`${api}rounds/${round.id}/close`} back={back} submit={t('adm.close_campaign')} />}
        </div>}
        <Panel title={t('adm.campaign_rules')} id="regles">
          <Table label={t('adm.form')} head={[t('common.key'), t('adm.field'), t('common.type'), t('common.mandatory')]}>
            {round.form.map(item => <tr key={item.key}><td><code>{item.key}</code></td><td>{item.label}</td><td>{item.type}{item.choices.length ? ' : ' + item.choices.join(', ') : ''}</td><td>{item.required ? t('common.yes_lc') : t('common.no_lc')}</td></tr>)}
          </Table>
          <Table label={t('common.pieces')} head={[t('common.key'), t('common.piece'), t('adm.formats'), t('adm.size'), t('common.mandatory')]}>
            {round.documents.map(item => <tr key={item.key}><td><code>{item.key}</code></td><td>{item.label}</td><td>{item.formats.join(', ')}</td><td>{item.maxKb} Ko</td><td>{item.required ? t('common.yes_lc') : t('common.no_lc')}</td></tr>)}
          </Table>
          <Table label={t('adm.grid')} head={[t('common.key'), t('common.criterion'), t('adm.weight'), t('adm.scale')]}>
            {round.criteria.map(item => <tr key={item.key}><td><code>{item.key}</code></td><td>{item.label}</td><td>{item.weight}</td><td>/{item.max}</td></tr>)}
          </Table>
        </Panel>
        <Panel title={t('adm.files')} id="dossiers" actions={
          <form method="get" action={path} className="studio-inline"><input type="hidden" name="round" value={round.id} />
            <select name="state" defaultValue={filter} aria-label={t('adm.filter_state')}><option value="">{t('adm.all_states')}</option>
              {Object.entries(applicationStates).filter(([key]) => key !== 'draft').map(([key, [label]]) => <option key={key} value={key}>{t(label)}</option>)}</select>
            <button className="secondary" type="submit">{t('common.filter')}</button></form>}>
          {applications.length === 0 ? <p>{t('adm.no_file')}</p> : (
            <Table label={t('adm.files')} head={[t('appl.receipt'), t('role.candidate'), t('adm.filed_on'), t('common.state'), t('adm.average_score')]}>
              {applications.map(item => (
                <tr key={item.id}><td><a href={`${path}?application=${item.id}`}>{item.receipt ?? '—'}</a></td><td>{item.applicant ?? '—'}</td>
                  <td>{moment(item.submitted_at)}</td><td><State state={item.state} />{item.decision && ' ' + t(decisionLabels[item.decision])}</td>
                  <td>{item.score === null ? '—' : Number(item.score).toFixed(1)}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
      </main>
    );
  }

  // ------------------------------------------------------------------ scope
  const scopeId = field(search.scope);
  if (scopeIdFormat.test(scopeId)) {
    const data = await admissionsOverview(settings, actor, scopeId).catch(refused);
    if (!data) return denied;
    const back = `${path}?scope=${scopeId}`;
    const eligible = data.versions.filter(item => item.admission_open && item.allowed);
    return (
      <main id="contenu" className="studio">
        {crumbs([data.scope.label])}
        <section className="studio-heading"><p className="eyebrow">{t('adm.title')}</p><h1>{data.scope.label}</h1>
          <p>{t('adm.lead')}</p></section>
        {notice}
        <Panel title={t('adm.campaigns')} id="campagnes">
          {data.rounds.length === 0 ? <p>{t('adm.no_campaign')}</p> : (
            <Table label={t('adm.campaigns')} head={[t('adm.campaign'), t('adm.program'), t('common.period'), t('common.state'), t('adm.files')]}>
              {data.rounds.map(item => (
                <tr key={item.id}><td><a href={`${path}?round=${item.id}`}>{item.label}</a></td><td>{item.program_code}</td>
                  <td>{moment(item.opens_at)} → {moment(item.closes_at)}</td>
                  <td><Badge tone={roundStates[item.state][1]}>{t(roundStates[item.state][0])}</Badge></td>
                  <td>{Object.entries(item.counts).map(([state, total]) => `${applicationStates[state] ? t(applicationStates[state][0]) : state} : ${total}`).join(' · ') || '0'}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
        {data.rights.manage && (
          <Editor summary={t('adm.new_campaign')}>
            {eligible.length === 0 ? <p>{t('adm.no_open_version')}</p> : (
              <ActionForm action={`${api}rounds`} back={back} submit={t('adm.create_campaign')}>
                <label>{t('adm.program')}<select name="versionId" required>{eligible.map(item => <option key={item.id} value={item.id}>{item.code} — {item.title} (v{item.number})</option>)}</select></label>
                <label>{t('common.name_of')}<input name="label" required maxLength={200} /></label>
                <label>{t('adm.opens_at')}<input name="opensAt" type="datetime-local" required /></label>
                <label>{t('common.closing_utc')}<input name="closesAt" type="datetime-local" required /></label>
                <label className="studio-wide">{t('adm.form_prefix')} <code>{t('adm.form_syntax')}</code>
                  <textarea name="form" required rows={6} /></label>
                <label className="studio-wide">{t('adm.documents_prefix')} <code>{t('adm.documents_syntax')}</code><textarea name="documents" rows={4} /></label>
                <label className="studio-wide">{t('adm.grid_prefix')} <code>{t('adm.grid_syntax')}</code><textarea name="criteria" rows={4} /></label>
                <label className="studio-wide">{t('adm.published_guidance')}<textarea name="instructions" maxLength={4000} /></label>
              </ActionForm>
            )}
          </Editor>
        )}
      </main>
    );
  }

  const scopes = await admissionsContexts(settings, actor);
  return (
    <main id="contenu" className="studio">
      {crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('adm.title')}</h1><p>{t('adm.pick_scope')}</p></section>
      {notice}
      {scopes.length === 0 ? <p className="card-note">{t('adm.no_scope')}</p> : (
        <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>
      )}
    </main>
  );
}
