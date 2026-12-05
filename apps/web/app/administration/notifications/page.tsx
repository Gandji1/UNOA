import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { notificationContexts, notificationOverview } from '@/lib/notifications/admin';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('notify.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/notifications';
const api = '/api/v1/notifications/';
const channelLabels: Record<string, Key> = { internal: 'notify.channel.internal', email: 'common.email', sms: 'notify.channel.sms' };
const queueLabels: Record<string, Key> = { queued: 'common.pending', running: 'state.running', failed: 'notify.retry', done: 'notify.sent', skipped: 'notify.skipped', dead: 'notify.dead' };
const statusTone = { sent: 'ok', failed: 'danger', skipped: 'muted' } as const;

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Notifications({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const crumbs = (label?: string) => <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> ›{' '}
    {label ? <><a href={path}>{t('notify.title')}</a> › <span aria-current="page">{label}</span></> : <span aria-current="page">{t('notify.title')}</span>}</nav>;

  if (scopeIdFormat.test(scopeId)) {
    const data = await notificationOverview(settings, actor, scopeId).catch(refused);
    if (!data) return <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('notify.title')}</h1>{notice}<p>{t('common.scope_denied')}</p></section></main>;
    const back = `${path}?scope=${scopeId}`;
    return (
      <main id="contenu" className="studio">
        {crumbs(data.scope.label)}
        <section className="studio-heading"><p className="eyebrow">{t('notify.eyebrow')}</p><h1>{data.scope.label}</h1>
          <p>{t('notify.lead')}</p></section>
        {notice}
        <Panel title={t('notify.templates')} id="modeles">
          {data.templates.length === 0 ? <p>{t('notify.no_template')}</p> : (
            <Table label={t('notify.templates')} head={[t('common.event'), t('notify.channel'), t('common.language'), t('notify.subject_body'), t('common.scope'), t('common.state'), '']}>
              {data.templates.map(item => (
                <tr key={item.id}><td><code>{item.event_code}</code></td><td>{t(channelLabels[item.channel])}</td><td>{item.language}</td>
                  <td><strong>{item.subject}</strong><p className="muted">{item.body}</p></td><td>{item.scope_label}{!item.own && (' ' + t('notify.inherited'))}</td>
                  <td>{item.state === 'published' ? <Badge tone="ok">{t('state.published_m')}</Badge> : <Badge tone="warn">{t('state.draft')}</Badge>}</td>
                  <td>{item.own && data.rights.publish && (item.state === 'draft'
                    ? <ActionForm inline action={api + 'publish'} back={back} hidden={{ templateId: item.id }} submit={t('common.publish')} />
                    : <ActionForm inline action={api + 'retire'} back={back} hidden={{ templateId: item.id }} submit={t('common.remove')} />)}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
        {data.rights.manage && (
          <Editor summary={t('notify.write_template')}>
            <ActionForm action={api + 'templates'} back={back} hidden={{ scopeId }} submit={t('act.save_draft')}
              confirm={t('notify.variables_help')}>
              <label>{t('common.event')}<select name="event">{data.events.map(item => <option key={item.code} value={item.code}>{item.code} — {item.variables.map(name => `{{${name}}}`).join(' ')}{item.sensitive ? ' (sensible)' : ''}</option>)}</select></label>
              <label>{t('notify.channel')}<select name="channel">{Object.entries(channelLabels).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
              <label>{t('common.language')}<select name="language"><option value="fr">{t('language.fr')}</option><option value="en">{t('language.en')}</option></select></label>
              <label className="studio-wide">{t('notify.subject')}<input name="subject" required maxLength={200} /></label>
              <label className="studio-wide">{t('notify.body')}<textarea name="body" maxLength={2000} rows={4} /></label>
            </ActionForm>
          </Editor>
        )}
        <Panel title={t('notify.log')} id="envois">
          {data.attempts.length === 0 ? <p>{t('notify.no_external')}</p> : (
            <Table label={t('notify.deliveries')} head={[t('common.date'), t('common.event'), t('notify.channel'), t('notify.recipient'), t('notify.adapter'), t('common.status'), t('notify.reference')]}>
              {data.attempts.map(item => (
                <tr key={item.id}><td>{moment(item.attempted_at)}</td><td><code>{item.event}</code></td><td>{t(channelLabels[item.channel])}</td>
                  <td>{item.recipient_masked}</td><td>{item.adapter}</td>
                  <td><Badge tone={statusTone[item.status as keyof typeof statusTone]}>{item.status === 'sent' ? t('notify.state.sent') : item.status === 'failed' ? t('notify.state.failed') : t('notify.state.skipped')}</Badge></td>
                  <td>{item.provider_ref ?? item.error ?? '—'}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
        {data.rights.jobs && (
          <Panel title={t('notify.queues')} id="files">
            <p>{Object.entries(queueLabels).map(([state, label]) => `${t(label)} : ${data.queue[state] ?? 0}`).join(' · ')}</p>
            {data.dead.length > 0 && (
              <Table label={t('notify.dead_letters')} head={[t('state.created_f'), t('common.event'), t('notify.attempts'), t('notify.last_error'), '']}>
                {data.dead.map(item => (
                  <tr key={item.id}><td>{moment(item.created_at)}</td><td><code>{item.event ?? item.kind}</code></td><td>{item.attempts}</td>
                    <td>{item.last_error}</td><td><ActionForm inline action={api + 'replay'} back={back} hidden={{ jobId: item.id }} submit={t('notify.replay')} /></td></tr>
                ))}
              </Table>
            )}
            {data.sandbox.length > 0 && <>
              <h3>{t('notify.sandbox')}</h3>
              <ul>{data.sandbox.map(item => <li key={item.id}>{moment(item.created_at)} · {t(channelLabels[item.channel])} → {item.recipient}
                {item.subject && <> · <strong>{item.subject}</strong></>}<pre className="muted">{item.body}</pre></li>)}</ul>
            </>}
          </Panel>
        )}
      </main>
    );
  }

  const scopes = await notificationContexts(settings, actor);
  return (
    <main id="contenu" className="studio">
      {crumbs()}
      <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('notify.title')}</h1><p>{t('common.pick_scope')}</p></section>
      {notice}
      {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : (
        <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>
      )}
    </main>
  );
}
