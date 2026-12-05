'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clock, say, type Said } from '@/lib/i18n/client';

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


export async function RoomLive({ sessionId, offeringId, initial, back, said }: {
  sessionId: string; offeringId: string; initial: RoomState; back: string; said: Said;
}) {
  const t = say(said);
  const when = clock(said);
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
      if (!response.ok) setFailed((await response.json().catch(() => ({}))).detail ?? t('room.refused'));
      await refresh();
    } catch {
      setFailed(t('room.offline'));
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
      else setFailed(body.detail ?? t('room.not_open'));
    } finally {
      setJoining(false);
      await refresh();
    }
  };

  return (
    <div className="room-grid">
      <section className="studio-panel room-stage" aria-label={t('room.conference')}>
        {joined
          ? <iframe ref={frame} className="room-frame" src={joined} title={t('room.live')}
              allow="camera; microphone; display-capture; fullscreen; speaker-selection" />
          : (
            <div className="room-placeholder">
              <p>{live ? t('room.running') : room.session.ended_at ? t('room.ended') : t('room.opens_before')}</p>
              <p className="muted">{t('room.joined_line', { count: room.present, waiting: room.waiting > 0 ? room.waiting + (' ' + t('room.waiting')) : t('room.no_waiting') })}</p>
              {!room.session.ended_at && (
                <button type="button" className="action" onClick={enter} disabled={joining || !room.open}>
                  {joining ? t('room.connecting') : room.session.lobby && !room.admitted ? t('room.knock') : t('room.join')}
                </button>
              )}
              {!room.provider && <p className="muted">{t('room.no_provider')}</p>}
            </div>
          )}
        {failed && <p className="studio-notice" role="alert">{failed}</p>}
        <div className="studio-actions">
          {!room.moderator && !room.session.ended_at && (room.myHand
            ? <button type="button" className="secondary" onClick={() => act('lower')}>
                {room.myHand.state === 'speaking' ? t('room.done_speaking') : t('room.lower_hand')}</button>
            : <button type="button" className="secondary" onClick={() => act('raise')}>{t('room.raise_hand')}</button>)}
          <a className="secondary" href={`/apprendre/${offeringId}`}>{t('room.back_to_course')}</a>
        </div>
      </section>

      <section className="studio-panel" aria-label={t('room.people')}>
        <h2>{t('room.in_room')}</h2>
        {room.hands.length === 0 ? <p className="muted">{t('room.no_hand')}</p> : (
          <ul className="room-list">
            {room.hands.map(hand => (
              <li key={hand.id}>
                <span>✋ {hand.name ?? t('role.participant')}{hand.note ? ' — ' + hand.note : ''}{hand.state === 'speaking' && <Tag>{t('room.speaking')}</Tag>}</span>
                {room.moderator && (
                  <span className="room-actions">
                    {hand.state === 'raised' && <button type="button" className="tool-chip" onClick={() => act('hand', { handId: hand.id, state: 'speaking' })}>{t('room.give_floor')}</button>}
                    <button type="button" className="tool-chip" onClick={() => act('hand', { handId: hand.id, state: 'done' })}>{t('room.finish')}</button>
                    {hand.state === 'raised' && <button type="button" className="tool-chip" onClick={() => act('hand', { handId: hand.id, state: 'declined' })}>{t('act.refuse')}</button>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {room.moderator && room.admissions.length > 0 && (
          <>
            <h3>{t('room.admissions')}</h3>
            <ul className="room-list">
              {room.admissions.map(person => (
                <li key={person.account_id}>
                  <span>{person.name ?? t('role.participant')} <Tag>{person.state === 'waiting' ? t('room.waiting') : person.state === 'admitted' ? t('room.admitted') : person.state === 'refused' ? t('state.refused_lc') : t('room.excluded')}</Tag></span>
                  <span className="room-actions">
                    {person.state === 'waiting' && <button type="button" className="tool-chip" onClick={() => act('admit', { accountId: person.account_id })}>{t('act.authorise')}</button>}
                    {person.state === 'waiting' && <button type="button" className="tool-chip" onClick={() => act('refuse', { accountId: person.account_id, reason: t('room.refused_by_moderation') })}>{t('act.refuse')}</button>}
                    {person.state === 'admitted' && <button type="button" className="tool-chip" onClick={() => act('remove', { accountId: person.account_id, reason: t('room.removed_by_moderation') })}>{t('room.remove')}</button>}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="studio-panel" aria-label={t('room.questions')}>
        <h2>{t('room.questions')}</h2>
        {room.session.questions_open && !room.session.ended_at && (
          <form className="studio-inline" onSubmit={async event => {
            event.preventDefault();
            const field = event.currentTarget.elements.namedItem('body') as HTMLInputElement;
            if (field.value.trim()) { await act('ask', { body: field.value }); field.value = ''; }
          }}>
            <label className="studio-wide">{t('room.ask')}<input name="body" required maxLength={2000} /></label>
            <button className="secondary" type="submit">{t('common.send')}</button>
          </form>
        )}
        {room.questions.length === 0 ? <p className="muted">{t('room.no_question')}</p> : (
          <ul className="room-questions">
            {room.questions.map(question => (
              <li key={question.id} className={question.answer ? 'answered' : ''}>
                <p><strong>{question.name ?? t('role.participant')}</strong> : {question.body ?? <em>{t('room.question_hidden')}</em>}
                  {question.hidden && <Tag>{t('room.hidden_f')}</Tag>}</p>
                {question.answer && <p className="room-answer">{t('room.answer_line', { answer: question.answer })}</p>}
                <span className="room-actions">
                  {!question.own && !question.hidden && (
                    <button type="button" className="tool-chip" aria-pressed={question.voted} onClick={() => act('vote', { questionId: question.id, remove: question.voted })}>
                      ▲ {question.votes}
                    </button>
                  )}
                  {question.own && <span className="muted">▲ {question.votes}</span>}
                  {room.moderator && !question.answer && (
                    <button type="button" className="tool-chip" onClick={async () => {
                      const answer = prompt(t('room.answer_prompt'));
                      if (answer) await act('answer', { questionId: question.id, answer });
                    }}>{t('act.reply')}</button>
                  )}
                  {room.moderator && !question.hidden && (
                    <button type="button" className="tool-chip" onClick={() => act('hide', { kind: 'question', itemId: question.id, reason: t('room.off_topic') })}>{t('common.hide')}</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="studio-panel" aria-label={t('room.chat')}>
        <h2>{t('room.exchanges')}</h2>
        <ol className="room-chat" aria-live="polite">
          {room.messages.length === 0 && <li className="muted">{t('empty.no_message')}</li>}
          {room.messages.map(message => (
            <li key={message.id}>
              <span className="muted">{when(message.created_at)}</span> <strong>{message.name ?? t('role.participant')}</strong> :{' '}
              {message.body ?? <em>{t('room.message_hidden')}</em>}
              {room.moderator && !message.hidden && (
                <button type="button" className="tool-chip" onClick={() => act('hide', { kind: 'message', itemId: message.id })}>{t('common.hide')}</button>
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
            <label className="studio-wide">{t('common.message')}<input name="body" required maxLength={2000} /></label>
            <button className="secondary" type="submit">{t('common.send')}</button>
          </form>
        )}
        <noscript><p className="muted">{t('room.no_script')}</p></noscript>
      </section>
      <p className="sr" role="status">{t('room.status_line', { present: room.present, hands: room.hands.length })}</p>
      <form method="post" action={api + 'knock'} hidden><input type="hidden" name="return" value={back} /></form>
    </div>
  );
}

const Tag = ({ children }: { children: React.ReactNode }) => <span className="badge badge-muted">{children}</span>;
