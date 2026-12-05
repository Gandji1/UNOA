import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatInZone } from '@unoa/domain/time';
import { scopeIdFormat } from '@/lib/iam/settings';
import { roomView } from '@/lib/live/room';
import { ActionForm, Badge, Editor, Panel } from '../../../../administration/forms';
import { learner, refusedAs } from '../../../session';
import { RoomLive } from './live';
import { roomKeys } from '@/lib/i18n/screens';
import { Notice } from '@/lib/i18n/ui';
import { dictate, speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('hall.title') };
}
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string; sessionId: string }>; searchParams: Promise<{ error?: string; message?: string }> };

export default async function Salle({ params, searchParams }: Props) {
  const { t } = await speak();
  const { id, sessionId } = await params;
  if (!scopeIdFormat.test(id) || !scopeIdFormat.test(sessionId)) notFound();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await roomView(settings, actor, sessionId).catch(refusedAs(null));
  if (!data) return <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('hall.title')}</h1>
    <p>{t('hall.reserved')}</p></section></main>;
  const { session, offering, moderator, admitted, open } = data;
  const back = `/apprendre/${offering.id}/salle/${session.id}`;
  const api = `/api/v1/live/sessions/${session.id}/room/`;
  const ended = !!session.ended_at;
  return (
    <main id="contenu" className="studio room">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/apprendre">{t('nav.my_courses')}</a> › <a href={`/apprendre/${offering.id}`}>{offering.title}</a> ›{' '}
        <span aria-current="page">{session.title}</span></nav>
      <section className="studio-heading">
        <p className="eyebrow">{t('hall.conference_line', { title: offering.title })}</p>
        <h1>{session.title}</h1>
        <p>{formatInZone(session.starts_at, offering.time_zone)}
          {session.started_at && !ended && <Badge tone="ok">{t('hall.live_lc')}</Badge>}
          {ended && <Badge tone="muted">{t('learn.done_f')}</Badge>}
          {session.recording_planned && <Badge tone="warn">{t('learn.recording_announced')}</Badge>}
          {session.lobby && <Badge tone="info">{t('hall.lobby_lc')}</Badge>}</p>
        {session.agenda && <p className="muted">{session.agenda}</p>}
      </section>
      <Notice t={t} error={search.error} message={search.message} />

      {moderator && (
        <section className="studio-panel">
          <div className="studio-actions">
            {!session.started_at && open && <ActionForm inline action={api + 'start'} back={back} submit={t('hall.open_session')} />}
            {session.started_at && !ended && <ActionForm inline action={api + 'end'} back={back} submit={t('hall.close_session')} confirm={t('hall.close_warning')} />}
          </div>
          <Editor summary={t('hall.settings')}>
            <ActionForm action={api + 'settings'} back={back} submit={t('common.save')}>
              <label className="studio-checkbox"><input type="checkbox" name="lobby" defaultChecked={session.lobby} /> {t('hall.lobby_option')}</label>
              <label className="studio-checkbox"><input type="checkbox" name="questionsOpen" defaultChecked={session.questions_open} /> {t('hall.questions_open')}</label>
              <label className="studio-checkbox"><input type="checkbox" name="chatOpen" defaultChecked={session.chat_open} /> {t('hall.chat_open')}</label>
            </ActionForm>
          </Editor>
        </section>
      )}

      <RoomLive sessionId={session.id} offeringId={offering.id} initial={data} back={back} said={await dictate(roomKeys)} />

      {ended && (
        <Panel title={t('hall.after')} id="apres">
          {session.replay_asset_id
            ? <video className="player" controls preload="metadata" src={`/api/v1/lms/files/${session.replay_asset_id}`} aria-label={t('hall.replay_prefix') + session.title} />
            : session.replay_url ? <p><a className="secondary" href={session.replay_url} rel="noopener noreferrer">{t('hall.watch_replay')}</a></p>
              : <p>{t('hall.no_replay')}</p>}
          {moderator && !session.replay_asset_id && (
            <Editor summary={t('hall.attach_recording')}>
              <p className="studio-help">{t('hall.attach_help')}</p>
              <ActionForm action={api + 'recording'} back={back} submit={t('hall.attach')}>
                <label className="studio-wide">{t('hall.file_id')}<input name="assetId" required maxLength={40} placeholder="00000000-0000-0000-0000-000000000000" /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
      )}

      {data.resources.length > 0 && (
        <Panel title={t('hall.documents')} id="documents">
          <ul>{data.resources.map(item => <li key={item.id}><a href={item.url} rel="noopener noreferrer">{item.title}</a></li>)}</ul>
        </Panel>
      )}

      {!data.provider && (
        <p className="studio-notice" role="note">{t('hall.no_provider')}</p>
      )}
      {!admitted && session.lobby && <p className="studio-notice">{t('hall.in_lobby')}</p>}
    </main>
  );
}
