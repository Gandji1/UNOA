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

export const metadata: Metadata = { title: 'Salle de conférence' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string; sessionId: string }>; searchParams: Promise<{ error?: string; message?: string }> };

export default async function Salle({ params, searchParams }: Props) {
  const { t } = await speak();
  const { id, sessionId } = await params;
  if (!scopeIdFormat.test(id) || !scopeIdFormat.test(sessionId)) notFound();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await roomView(settings, actor, sessionId).catch(refusedAs(null));
  if (!data) return <main id="contenu" className="studio"><section className="studio-panel"><h1>Salle de conférence</h1>
    <p>Séance réservée aux participants de la promotion.</p></section></main>;
  const { session, offering, moderator, admitted, open } = data;
  const back = `/apprendre/${offering.id}/salle/${session.id}`;
  const api = `/api/v1/live/sessions/${session.id}/room/`;
  const ended = !!session.ended_at;
  return (
    <main id="contenu" className="studio room">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/apprendre">{t('nav.my_courses')}</a> › <a href={`/apprendre/${offering.id}`}>{offering.title}</a> ›{' '}
        <span aria-current="page">{session.title}</span></nav>
      <section className="studio-heading">
        <p className="eyebrow">Conférence · {offering.title}</p>
        <h1>{session.title}</h1>
        <p>{formatInZone(session.starts_at, offering.time_zone)}
          {session.started_at && !ended && <Badge tone="ok">en direct</Badge>}
          {ended && <Badge tone="muted">terminée</Badge>}
          {session.recording_planned && <Badge tone="warn">enregistrement annoncé</Badge>}
          {session.lobby && <Badge tone="info">salle d’attente</Badge>}</p>
        {session.agenda && <p className="muted">{session.agenda}</p>}
      </section>
      <Notice t={t} error={search.error} message={search.message} />

      {moderator && (
        <section className="studio-panel">
          <div className="studio-actions">
            {!session.started_at && open && <ActionForm inline action={api + 'start'} back={back} submit="Ouvrir la séance et prévenir les étudiants" />}
            {session.started_at && !ended && <ActionForm inline action={api + 'end'} back={back} submit="Clore la séance" confirm="Les demandes de parole en cours seront closes." />}
          </div>
          <Editor summary="Réglages de la salle">
            <ActionForm action={api + 'settings'} back={back} submit={t('common.save')}>
              <label className="studio-checkbox"><input type="checkbox" name="lobby" defaultChecked={session.lobby} /> Salle d’attente : j’autorise chaque entrée</label>
              <label className="studio-checkbox"><input type="checkbox" name="questionsOpen" defaultChecked={session.questions_open} /> Questions ouvertes</label>
              <label className="studio-checkbox"><input type="checkbox" name="chatOpen" defaultChecked={session.chat_open} /> Échanges écrits ouverts</label>
            </ActionForm>
          </Editor>
        </section>
      )}

      <RoomLive sessionId={session.id} offeringId={offering.id} initial={data} back={back} said={await dictate(roomKeys)} />

      {ended && (
        <Panel title="Après la séance" id="apres">
          {session.replay_asset_id
            ? <video className="player" controls preload="metadata" src={`/api/v1/lms/files/${session.replay_asset_id}`} aria-label={'Rediffusion : ' + session.title} />
            : session.replay_url ? <p><a className="secondary" href={session.replay_url} rel="noopener noreferrer">Voir la rediffusion</a></p>
              : <p>Aucune rediffusion n’est publiée.</p>}
          {moderator && !session.replay_asset_id && (
            <Editor summary="Joindre l’enregistrement à la séance">
              <p className="studio-help">Importez d’abord le fichier dans la médiathèque du studio, puis indiquez-le ici. La rediffusion est refusée si une personne a refusé d’être enregistrée.</p>
              <ActionForm action={api + 'recording'} back={back} submit="Joindre l’enregistrement">
                <label className="studio-wide">Identifiant du fichier (médiathèque)<input name="assetId" required maxLength={40} placeholder="00000000-0000-0000-0000-000000000000" /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
      )}

      {data.resources.length > 0 && (
        <Panel title="Documents de la séance" id="documents">
          <ul>{data.resources.map(item => <li key={item.id}><a href={item.url} rel="noopener noreferrer">{item.title}</a></li>)}</ul>
        </Panel>
      )}

      {!data.provider && (
        <p className="studio-notice" role="note">Le service de visioconférence n’est pas encore activé pour cet établissement : la salle, les questions,
          la modération et les présences fonctionnent, mais l’image et le son ne peuvent pas être diffusés. L’administration doit renseigner le fournisseur.</p>
      )}
      {!admitted && session.lobby && <p className="studio-notice">Vous êtes en salle d’attente : l’équipe pédagogique doit vous autoriser à entrer.</p>}
    </main>
  );
}
