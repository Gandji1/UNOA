import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { majorityLabels } from '@unoa/domain/governance';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { councilDetails, govContexts, govOverview, meetingDetails } from '@/lib/governance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { MeetingView, meetingStates } from './meeting';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('gov.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/gouvernance';
const api = '/api/v1/gov/';
const offices: Record<string, Key> = { chair: 'office.chair', secretary: 'office.secretary', member: 'common.member', guest: 'office.guest' };

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Gouvernance({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const denied = <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('gov.title')}</h1>{notice}<p>{t('common.item_unreachable')}</p></section></main>;
  const crumbs = (...parts: [string, string?][]) => <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <a href={path}>{t('gov.title')}</a>
    {parts.map(([label, href], index) => <span key={index}> › {href ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}</span>)}</nav>;

  const meetingId = field(search.seance);
  if (scopeIdFormat.test(meetingId)) {
    const data = await meetingDetails(settings, actor, meetingId).catch(refused);
    if (!data) return denied;
    return (
      <main id="contenu" className="studio">
        {crumbs([data.council.name, `${path}?conseil=${data.council.id}`], [data.meeting.title])}
        {notice}
        <MeetingView data={data} back={`${path}?seance=${meetingId}`} />
      </main>
    );
  }

  const councilId = field(search.conseil);
  if (scopeIdFormat.test(councilId)) {
    const data = await councilDetails(settings, actor, councilId).catch(refused);
    if (!data) return denied;
    const { council, rights } = data;
    const back = `${path}?conseil=${council.id}`;
    const active = data.members.filter(item => !item.ends_on || item.ends_on > new Date().toISOString().slice(0, 10));
    return (
      <main id="contenu" className="studio">
        {crumbs([council.scope_label, `${path}?scope=${council.scope_id}`], [council.name])}
        <section className="studio-heading"><p className="eyebrow">{council.kind} · {council.scope_label}</p><h1>{council.name}</h1>
          <p className="muted">{t('gov.quorum')} {council.quorum_percent} % · {t(majorityLabels[council.majority])}</p></section>
        {notice}
        <Panel title={t('gov.meetings')} id="seances">
          {data.meetings.length === 0 ? <p>{t('gov.no_meeting')}</p> : (
            <Table label={t('gov.meetings')} head={[t('common.sitting'), t('common.date'), t('common.place'), t('common.state')]}>
              {data.meetings.map(item => <tr key={item.id}><td><a href={`${path}?seance=${item.id}`}>{item.title}</a></td><td>{moment(item.scheduled_at)}</td>
                <td>{item.place}</td><td><Badge tone={meetingStates[item.state][1]}>{t(meetingStates[item.state][0])}</Badge></td></tr>)}
            </Table>
          )}
          {rights?.secretary && (
            <Editor summary={t('gov.prepare_meeting')}>
              <ActionForm action={api + 'meetings'} back={back} hidden={{ councilId: council.id }} submit={t('gov.create_meeting')}>
                <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} placeholder={t('gov.meeting_example')} /></label>
                <label>{t('common.datetime_utc')}<input name="scheduledAt" type="datetime-local" required /></label>
                <label>{t('gov.place_or_link')}<input name="place" required maxLength={500} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
        <Panel title={t('gov.members')} id="membres">
          <Table label={t('common.members')} head={[t('common.member'), t('common.office'), t('gov.vote'), t('gov.term'), '']}>
            {data.members.map(item => (
              <tr key={item.id}><td>{item.name ?? '—'}</td><td>{t(offices[item.office])}</td><td>{item.voting ? t('common.yes') : t('common.no')}</td>
                <td>{item.starts_on} → {item.ends_on ?? t('gov.term_running')}</td>
                <td>{rights?.manage && (!item.ends_on || item.ends_on > new Date().toISOString().slice(0, 10)) && (
                  <ActionForm inline action={api + 'end-member'} back={back} hidden={{ councilId: council.id, memberId: item.id }} submit={t('gov.end_term')}>
                    <input name="endsOn" type="date" required aria-label={t('gov.term_end_of', { name: item.name ?? '' })} /></ActionForm>
                )}</td></tr>
            ))}
          </Table>
          {rights?.manage && (
            <Editor summary={t('gov.appoint_member')}>
              {data.candidates.length === 0 ? <p>{t('gov.no_account')}</p> : (
                <ActionForm action={api + 'members'} back={back} hidden={{ councilId: council.id, voting: 'true' }} submit={t('act.appoint')}>
                  <label>{t('common.person')}<select name="accountId">{data.candidates.map(item => <option key={item.id} value={item.id}>{item.display_name ?? item.id.slice(0, 8)}</option>)}</select></label>
                  <label>{t('common.office')}<select name="office">{Object.entries(offices).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
                  <label>{t('gov.term_from')}<input name="startsOn" type="date" required /></label>
                  <label>{t('gov.term_until')}<input name="endsOn" type="date" /></label>
                </ActionForm>
              )}
            </Editor>
          )}
        </Panel>
        <Panel title={t('gov.delegations')} id="delegations">
          {data.delegations.length === 0 ? <p>{t('gov.no_delegation')}</p> :
            <ul>{data.delegations.map(item => <li key={item.id}>{t('gov.delegation_line', { name: item.name ?? '', from: item.starts_on, to: item.ends_on, reason: item.reason ?? '' })}</li>)}</ul>}
          {rights?.manage && active.length > 0 && (
            <ActionForm inline action={api + 'delegations'} back={back} hidden={{ councilId: council.id }} submit={t('gov.delegate')}>
              <select name="memberId" aria-label={t('gov.delegate_to')}>{active.filter(item => item.voting).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <input name="startsOn" type="date" required aria-label={t('common.start')} /><input name="endsOn" type="date" required aria-label={t('common.end')} />
              <input name="reason" required maxLength={500} placeholder={t('common.reason')} aria-label={t('gov.delegation_reason')} />
            </ActionForm>
          )}
        </Panel>
      </main>
    );
  }

  const scopeId = field(search.scope);
  if (scopeIdFormat.test(scopeId)) {
    const data = await govOverview(settings, actor, scopeId).catch(refused);
    if (!data) return denied;
    return (
      <main id="contenu" className="studio">
        {crumbs([data.scope.label])}
        <section className="studio-heading"><p className="eyebrow">{t('gov.eyebrow')}</p><h1>Conseils — {data.scope.label}</h1>
          <p>{t('gov.lead')}</p></section>
        {notice}
        <Panel title={t('gov.councils')} id="conseils">
          {data.councils.length === 0 ? <p>{t('gov.no_council')}</p> : (
            <Table label={t('gov.councils')} head={[t('gov.council'), t('common.nature'), t('common.scope'), t('common.members'), t('gov.meetings')]}>
              {data.councils.map(item => <tr key={item.id}><td><a href={`${path}?conseil=${item.id}`}>{item.name}</a></td><td>{item.kind}</td>
                <td>{item.scope_label}</td><td>{item.members}</td><td>{item.meetings}</td></tr>)}
            </Table>
          )}
        </Panel>
        {data.rights.manage && (
          <Editor summary={t('gov.create_council')}>
            <ActionForm action={api + 'councils'} back={`${path}?scope=${scopeId}`} hidden={{ scopeId }} submit={t('gov.create_council_submit')}>
              <label className="studio-wide">{t('common.name')}<input name="name" required maxLength={200} placeholder={t('gov.council_example')} /></label>
              <label>{t('common.nature')}<input name="kind" required maxLength={120} placeholder={t('gov.council_kind_example')} /></label>
              <label>{t('gov.quorum')}<input name="quorumPercent" type="number" min={1} max={100} defaultValue={50} required /></label>
              <label>{t('gov.majority')}<select name="majority">{Object.entries(majorityLabels).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
            </ActionForm>
          </Editor>
        )}
      </main>
    );
  }

  const scopes = await govContexts(settings, actor);
  return (
    <main id="contenu" className="studio">
      {crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('gov.title')}</h1><p>{t('common.pick_unit')}</p></section>
      {notice}
      {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : (
        <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>
      )}
    </main>
  );
}
