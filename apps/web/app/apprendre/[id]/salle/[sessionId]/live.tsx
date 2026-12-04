'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// The room as the people in it see it: the conference itself, who is there, the
// raised hands, the questions and the written exchanges, refreshed every few
// seconds. Everything also works without this script, through the ordinary
// forms of the page below, so a weak browser is never left out.

type Person = { account_id: string; name: string | null; state: string; reason: string | null };
type Hand = { id: string; account_id: string; name: string | null; note: string | null; state: string };
type Question = { id: string; name: string | null; body: string | null; answer: string | null; votes: number; voted: boolean; hidden: boolean; own: boolean };
type Message = { id: string; name: string | null; body: string | null; hidden: boolean; created_at: string };
export interface RoomState {
  moderator: boolean; admitted: boolean; open: boolean; provider: boolean; present: number; waiting: number;
  admissions: Person[]; hands: Hand[]; questions: Question[]; messages: Message[];
  myHand: Hand | null; session: { id: string; questions_open: boolean; chat_open: boolean; lobby: boolean; started_at: string | null; ended_at: string | null };
}

const when = (value: string) => new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function RoomLive({ sessionId, offeringId, initial, back }: { sessionId: string; offeringId: string; initial: RoomState; back: string }) {
  const [room, setRoom] = useState<RoomState>(initial);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const api = `/api/v1/live/sessions/${sessionId}/room/`;
  const live = !!room.session.started_at && !room.session.ended_at;

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/v1/live/sessions/${sessionId}/room`, { headers: { Accept: 'application/json' } });
      if (response.ok) setRoom(await response.json());
    } catch { /* the page keeps the last state it knows */ }
  }, [sessionId]);

  useEffect(() => {
    if (room.session.ended_at) return;
    const timer = setInterval(refresh, 6000);
    return () => clearInterval(timer);
  }, [refresh, room.session.ended_at]);

  const act = async (action: string, data: Record<string, unknown> = {}) => {
    setFailed(null);
    try {
      const response = await fetch(api + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      if (!response.ok) setFailed((await response.json().catch(() => ({}))).detail ?? 'Action refusée');
      await refresh();
    } catch {
      setFailed('Action impossible : vérifiez votre connexion');
    }
  };

  const enter = async () => {
    setJoining(true);
    setFailed(null);
    try {
      if (room.session.lobby && !room.admitted) await act('knock');
      const response = await fetch(`/api/v1/live/sessions/${sessionId}/join`, { method: 'POST', headers: { Accept: 'application/json' } });
      const body = await response.json().catch(() => ({}));
      if (response.ok && body.url) setJoined(body.url);
      else setFailed(body.detail ?? 'La salle n’est pas ouverte');
    } finally {
      setJoining(false);
      await refresh();
    }
  };

  return (
    <div className="room-grid">
      <section className="studio-panel room-stage" aria-label="Conférence">
        {joined
          ? <iframe ref={frame} className="room-frame" src={joined} title="Conférence en direct"
              allow="camera; microphone; display-capture; fullscreen; speaker-selection" />
          : (
            <div className="room-placeholder">
              <p>{live ? 'La séance est en cours.' : room.session.ended_at ? 'La séance est terminée.' : 'La salle ouvre quinze minutes avant le début.'}</p>
              <p className="muted">{room.present} personne(s) ont rejoint · {room.waiting > 0 ? room.waiting + ' en attente' : 'aucune attente'}</p>
              {!room.session.ended_at && (
                <button type="button" className="action" onClick={enter} disabled={joining || !room.open}>
                  {joining ? 'Connexion…' : room.session.lobby && !room.admitted ? 'Demander à entrer' : 'Rejoindre la salle'}
                </button>
              )}
              {!room.provider && <p className="muted">Image et son indisponibles : service de visioconférence non activé.</p>}
            </div>
          )}
        {failed && <p className="studio-notice" role="alert">{failed}</p>}
        <div className="studio-actions">
          {!room.moderator && !room.session.ended_at && (room.myHand
            ? <button type="button" className="secondary" onClick={() => act('lower')}>
                {room.myHand.state === 'speaking' ? 'J’ai terminé' : 'Retirer ma demande de parole'}</button>
            : <button type="button" className="secondary" onClick={() => act('raise')}>Demander la parole</button>)}
          <a className="secondary" href={`/apprendre/${offeringId}`}>Revenir au cours</a>
        </div>
      </section>

      <section className="studio-panel" aria-label="Participants et demandes de parole">
        <h2>Dans la salle</h2>
        {room.hands.length === 0 ? <p className="muted">Aucune demande de parole.</p> : (
          <ul className="room-list">
            {room.hands.map(hand => (
              <li key={hand.id}>
                <span>✋ {hand.name ?? 'Participant'}{hand.note ? ' — ' + hand.note : ''}{hand.state === 'speaking' && <Tag>au micro</Tag>}</span>
                {room.moderator && (
                  <span className="room-actions">
                    {hand.state === 'raised' && <button type="button" className="tool-chip" onClick={() => act('hand', { handId: hand.id, state: 'speaking' })}>Donner la parole</button>}
                    <button type="button" className="tool-chip" onClick={() => act('hand', { handId: hand.id, state: 'done' })}>Terminer</button>
                    {hand.state === 'raised' && <button type="button" className="tool-chip" onClick={() => act('hand', { handId: hand.id, state: 'declined' })}>Refuser</button>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {room.moderator && room.admissions.length > 0 && (
          <>
            <h3>Entrées</h3>
            <ul className="room-list">
              {room.admissions.map(person => (
                <li key={person.account_id}>
                  <span>{person.name ?? 'Participant'} <Tag>{person.state === 'waiting' ? 'en attente' : person.state === 'admitted' ? 'dans la salle' : person.state === 'refused' ? 'refusé' : 'exclu'}</Tag></span>
                  <span className="room-actions">
                    {person.state === 'waiting' && <button type="button" className="tool-chip" onClick={() => act('admit', { accountId: person.account_id })}>Autoriser</button>}
                    {person.state === 'waiting' && <button type="button" className="tool-chip" onClick={() => act('refuse', { accountId: person.account_id, reason: 'Accès refusé par la modération' })}>Refuser</button>}
                    {person.state === 'admitted' && <button type="button" className="tool-chip" onClick={() => act('remove', { accountId: person.account_id, reason: 'Exclusion par la modération' })}>Exclure</button>}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="studio-panel" aria-label="Questions">
        <h2>Questions</h2>
        {room.session.questions_open && !room.session.ended_at && (
          <form className="studio-inline" onSubmit={async event => {
            event.preventDefault();
            const field = event.currentTarget.elements.namedItem('body') as HTMLInputElement;
            if (field.value.trim()) { await act('ask', { body: field.value }); field.value = ''; }
          }}>
            <label className="studio-wide">Poser une question<input name="body" required maxLength={2000} /></label>
            <button className="secondary" type="submit">Envoyer</button>
          </form>
        )}
        {room.questions.length === 0 ? <p className="muted">Aucune question pour le moment.</p> : (
          <ul className="room-questions">
            {room.questions.map(question => (
              <li key={question.id} className={question.answer ? 'answered' : ''}>
                <p><strong>{question.name ?? 'Participant'}</strong> : {question.body ?? <em>question masquée</em>}
                  {question.hidden && <Tag>masquée</Tag>}</p>
                {question.answer && <p className="room-answer">Réponse : {question.answer}</p>}
                <span className="room-actions">
                  {!question.own && !question.hidden && (
                    <button type="button" className="tool-chip" aria-pressed={question.voted} onClick={() => act('vote', { questionId: question.id, remove: question.voted })}>
                      ▲ {question.votes}
                    </button>
                  )}
                  {question.own && <span className="muted">▲ {question.votes}</span>}
                  {room.moderator && !question.answer && (
                    <button type="button" className="tool-chip" onClick={async () => {
                      const answer = prompt('Réponse à la question');
                      if (answer) await act('answer', { questionId: question.id, answer });
                    }}>Répondre</button>
                  )}
                  {room.moderator && !question.hidden && (
                    <button type="button" className="tool-chip" onClick={() => act('hide', { kind: 'question', itemId: question.id, reason: 'Hors sujet' })}>Masquer</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="studio-panel" aria-label="Échanges écrits">
        <h2>Échanges</h2>
        <ol className="room-chat" aria-live="polite">
          {room.messages.length === 0 && <li className="muted">Aucun message.</li>}
          {room.messages.map(message => (
            <li key={message.id}>
              <span className="muted">{when(message.created_at)}</span> <strong>{message.name ?? 'Participant'}</strong> :{' '}
              {message.body ?? <em>message masqué</em>}
              {room.moderator && !message.hidden && (
                <button type="button" className="tool-chip" onClick={() => act('hide', { kind: 'message', itemId: message.id })}>Masquer</button>
              )}
            </li>
          ))}
        </ol>
        {room.session.chat_open && !room.session.ended_at && (
          <form className="studio-inline" onSubmit={async event => {
            event.preventDefault();
            const field = event.currentTarget.elements.namedItem('body') as HTMLInputElement;
            if (field.value.trim()) { await act('say', { body: field.value }); field.value = ''; }
          }}>
            <label className="studio-wide">Message<input name="body" required maxLength={2000} /></label>
            <button className="secondary" type="submit">Envoyer</button>
          </form>
        )}
        <noscript><p className="muted">Sans script, utilisez les formulaires de la page du cours.</p></noscript>
      </section>
      <p className="sr" role="status">{room.present} personne(s) dans la salle, {room.hands.length} demande(s) de parole.</p>
      <form method="post" action={api + 'knock'} hidden><input type="hidden" name="return" value={back} /></form>
    </div>
  );
}

const Tag = ({ children }: { children: React.ReactNode }) => <span className="badge badge-muted">{children}</span>;
