import 'server-only';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { boundedText, choice, ensure, flag, optional, Problem, text, uuid, type Input } from '@/lib/shared/validation';
import { audit, transaction, type Queryable } from '@/lib/server/db';
import { dispatch, offeringRecipients } from '@/lib/notifications/store';
import { offeringFor, type OfferingRow } from '@/lib/lms/offerings';
import { liveProvider } from './provider';

// The conference room itself: admission, raised hands, questions and answers,
// written exchanges and moderation. The video stream belongs to the configured
// provider; the room, its people and its traces belong to UNOA.

export interface RoomSession {
  id: string; offering_id: string; title: string; agenda: string | null; starts_at: Date; ends_at: Date; state: string;
  lobby: boolean; questions_open: boolean; chat_open: boolean; recording_planned: boolean; replay_url: string | null;
  replay_asset_id: string | null; started_at: Date | null; ended_at: Date | null;
}

async function roomOf(store: Queryable, actor: string, id: unknown, lock = false) {
  const sessionId = uuid(id);
  const { rows } = await store.query<RoomSession>(`SELECT id, offering_id, title, agenda, starts_at, ends_at, state, lobby, questions_open, chat_open,
    recording_planned, replay_url, replay_asset_id, started_at, ended_at FROM unoa.live_session WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [sessionId]);
  ensure(rows[0], 404, 'Séance introuvable');
  const offering = await offeringFor(store, actor, rows[0].offering_id);
  ensure(offering.role, 403, 'Séance réservée aux participants de la promotion');
  return { session: rows[0], offering, moderator: offering.role === 'teacher' || offering.role === 'tutor' };
}
function requireModerator(moderator: boolean) {
  ensure(moderator, 403, 'Action réservée à l’équipe pédagogique de la séance');
}
const openWindow = (session: RoomSession) => {
  const now = Date.now();
  return session.state === 'scheduled' && now >= session.starts_at.getTime() - 15 * 60_000 && now <= session.ends_at.getTime() + 30 * 60_000;
};

/** Everything the room shows, in one read: the page polls it while the session runs. */
export async function roomView(settings: IamSettings, actor: string, id: string) {
  const store = database(settings);
  const { session, offering, moderator } = await roomOf(store, actor, id);
  const [admissions, hands, questions, messages, resources, attendance] = await Promise.all([
    store.query<{ account_id: string; name: string | null; state: string; reason: string | null; requested_at: Date }>(`
      SELECT admission.account_id, coalesce(member.display_name, account.display_name) AS name, admission.state, admission.reason, admission.requested_at
      FROM unoa.live_admission AS admission JOIN unoa.account ON account.id = admission.account_id
      LEFT JOIN unoa.offering_member AS member ON member.offering_id = $2 AND member.account_id = admission.account_id AND member.removed_at IS NULL
      WHERE admission.session_id = $1 ORDER BY admission.requested_at`, [session.id, session.offering_id]),
    store.query<{ id: string; account_id: string; name: string | null; note: string | null; state: string; raised_at: Date }>(`
      SELECT hand.id, hand.account_id, coalesce(member.display_name, account.display_name) AS name, hand.note, hand.state, hand.raised_at
      FROM unoa.live_hand AS hand JOIN unoa.account ON account.id = hand.account_id
      LEFT JOIN unoa.offering_member AS member ON member.offering_id = $2 AND member.account_id = hand.account_id AND member.removed_at IS NULL
      WHERE hand.session_id = $1 AND hand.state IN ('raised', 'speaking') ORDER BY hand.raised_at`, [session.id, session.offering_id]),
    store.query<{ id: string; name: string | null; body: string | null; answer: string | null; answered_at: Date | null; votes: number; voted: boolean; hidden: boolean; own: boolean; created_at: Date }>(`
      SELECT question.id, coalesce(member.display_name, account.display_name) AS name,
        CASE WHEN question.hidden_at IS NULL OR $3::boolean THEN question.body END AS body,
        question.answer, question.answered_at, question.hidden_at IS NOT NULL AS hidden, question.account_id = $2 AS own, question.created_at,
        (SELECT count(*)::int FROM unoa.live_question_vote WHERE question_id = question.id) AS votes,
        EXISTS (SELECT 1 FROM unoa.live_question_vote WHERE question_id = question.id AND account_id = $2) AS voted
      FROM unoa.live_question AS question JOIN unoa.account ON account.id = question.account_id
      LEFT JOIN unoa.offering_member AS member ON member.offering_id = $4 AND member.account_id = question.account_id AND member.removed_at IS NULL
      WHERE question.session_id = $1 ORDER BY question.answered_at IS NOT NULL, votes DESC, question.created_at`,
      [session.id, actor, moderator, session.offering_id]),
    store.query<{ id: string; name: string | null; body: string | null; hidden: boolean; created_at: Date }>(`
      SELECT message.id, coalesce(member.display_name, account.display_name) AS name,
        CASE WHEN message.hidden_at IS NULL OR $2::boolean THEN message.body END AS body, message.hidden_at IS NOT NULL AS hidden, message.created_at
      FROM unoa.live_message AS message JOIN unoa.account ON account.id = message.account_id
      LEFT JOIN unoa.offering_member AS member ON member.offering_id = $3 AND member.account_id = message.account_id AND member.removed_at IS NULL
      WHERE message.session_id = $1 ORDER BY message.created_at DESC LIMIT 200`, [session.id, moderator, session.offering_id]),
    store.query<{ id: string; title: string; url: string }>('SELECT id, title, url FROM unoa.live_resource WHERE session_id = $1 ORDER BY shared_at', [session.id]),
    store.query<{ present: number }>('SELECT count(*)::int AS present FROM unoa.live_attendance WHERE session_id = $1 AND first_joined_at IS NOT NULL', [session.id]),
  ]);
  const mine = admissions.rows.find(row => row.account_id === actor);
  const admitted = !session.lobby || moderator || mine?.state === 'admitted';
  return {
    session, offering, moderator, admitted, admission: mine ?? null,
    open: openWindow(session), provider: liveProvider() !== null,
    admissions: moderator ? admissions.rows : [],
    waiting: admissions.rows.filter(row => row.state === 'waiting').length,
    hands: hands.rows, questions: questions.rows, messages: messages.rows.reverse(), resources: resources.rows,
    present: attendance.rows[0]?.present ?? 0,
    myHand: hands.rows.find(row => row.account_id === actor) ?? null,
  };
}

export async function roomAction(settings: IamSettings, actor: string, id: string, action: string, input: Input, correlation: string) {
  return transaction(settings, 'unoa.live.room.' + uuid(id), async store => {
    const { session, offering, moderator } = await roomOf(store, actor, id, true);
    switch (action) {
      case 'knock': {
        ensure(session.lobby, 409, 'Cette séance n’a pas de salle d’attente');
        ensure(openWindow(session), 425, 'La salle ouvre quinze minutes avant le début');
        const { rows: [existing] } = await store.query<{ state: string }>('SELECT state FROM unoa.live_admission WHERE session_id = $1 AND account_id = $2', [session.id, actor]);
        ensure(existing?.state !== 'refused' && existing?.state !== 'removed', 403, 'Accès refusé par l’équipe pédagogique');
        if (!existing) await store.query('INSERT INTO unoa.live_admission(session_id, account_id) VALUES ($1, $2)', [session.id, actor]);
        return { sessionId: session.id };
      }
      case 'admit': case 'refuse': case 'remove': {
        requireModerator(moderator);
        const target = uuid(input.accountId);
        ensure(target !== actor, 422, 'Action destinée à un participant');
        const state = action === 'admit' ? 'admitted' : action === 'refuse' ? 'refused' : 'removed';
        const reason = optional(input.reason, text(500, 'Motif'));
        ensure(state === 'admitted' || reason, 400, 'Motivez le refus ou l’exclusion');
        const { rowCount } = await store.query(`INSERT INTO unoa.live_admission(session_id, account_id) VALUES ($1, $2)
          ON CONFLICT (session_id, account_id) DO NOTHING`, [session.id, target]);
        void rowCount;
        await store.query('UPDATE unoa.live_admission SET state = $3, reason = $4, decided_by = $5, decided_at = now() WHERE session_id = $1 AND account_id = $2',
          [session.id, target, state, reason, actor]);
        if (state !== 'admitted') await store.query("UPDATE unoa.live_hand SET state = 'done', decided_by = $3, decided_at = now() WHERE session_id = $1 AND account_id = $2 AND state IN ('raised', 'speaking')", [session.id, target, actor]);
        await audit(store, actor, offering.owner_scope_id, 'live.' + action, correlation, session.id);
        return { sessionId: session.id };
      }
      case 'raise': {
        ensure(openWindow(session), 425, 'La séance n’est pas ouverte');
        await store.query('INSERT INTO unoa.live_hand(session_id, account_id, note) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [session.id, actor, optional(input.note, text(300, 'Précision'))]);
        return { sessionId: session.id };
      }
      case 'lower': {
        await store.query("UPDATE unoa.live_hand SET state = 'done', decided_by = $2, decided_at = now() WHERE session_id = $1 AND account_id = $2 AND state IN ('raised', 'speaking')", [session.id, actor]);
        return { sessionId: session.id };
      }
      case 'hand': {
        requireModerator(moderator);
        const state = choice(input.state, ['speaking', 'done', 'declined'] as const, 'Décision');
        const updated = await store.query('UPDATE unoa.live_hand SET state = $3, decided_by = $4, decided_at = now() WHERE id = $1 AND session_id = $2', [uuid(input.handId), session.id, state, actor]);
        ensure(updated.rowCount === 1, 404, 'Demande introuvable');
        return { sessionId: session.id };
      }
      case 'ask': {
        ensure(session.questions_open, 409, 'Les questions sont fermées pour cette séance');
        const { rows } = await store.query<{ id: string }>('INSERT INTO unoa.live_question(session_id, account_id, body) VALUES ($1, $2, $3) RETURNING id',
          [session.id, actor, boundedText(input.body, 2000, 'Question')]);
        return { sessionId: session.id, questionId: rows[0].id };
      }
      case 'vote': {
        const questionId = uuid(input.questionId);
        const { rows: [question] } = await store.query<{ account_id: string }>('SELECT account_id FROM unoa.live_question WHERE id = $1 AND session_id = $2', [questionId, session.id]);
        ensure(question, 404, 'Question introuvable');
        ensure(question.account_id !== actor, 422, 'On ne soutient pas sa propre question');
        if (flag(input.remove)) await store.query('DELETE FROM unoa.live_question_vote WHERE question_id = $1 AND account_id = $2', [questionId, actor]);
        else await store.query('INSERT INTO unoa.live_question_vote(question_id, account_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [questionId, actor]);
        return { sessionId: session.id };
      }
      case 'answer': {
        requireModerator(moderator);
        const updated = await store.query('UPDATE unoa.live_question SET answer = $3, answered_by = $4, answered_at = now() WHERE id = $1 AND session_id = $2 AND answer IS NULL',
          [uuid(input.questionId), session.id, boundedText(input.answer, 4000, 'Réponse'), actor]);
        ensure(updated.rowCount === 1, 404, 'Question introuvable ou déjà répondue');
        return { sessionId: session.id };
      }
      case 'say': {
        ensure(session.chat_open, 409, 'Les échanges écrits sont fermés pour cette séance');
        ensure(!session.lobby || moderator || (await store.query("SELECT 1 FROM unoa.live_admission WHERE session_id = $1 AND account_id = $2 AND state = 'admitted'", [session.id, actor])).rows[0],
          403, 'Entrez d’abord dans la salle');
        await store.query('INSERT INTO unoa.live_message(session_id, account_id, body) VALUES ($1, $2, $3)', [session.id, actor, boundedText(input.body, 2000, 'Message')]);
        return { sessionId: session.id };
      }
      case 'hide': {
        requireModerator(moderator);
        const what = choice(input.kind, ['message', 'question'] as const, 'Élément');
        const table = what === 'message' ? 'unoa.live_message' : 'unoa.live_question';
        const reason = what === 'question' ? boundedText(input.reason, 500, 'Motif') : null;
        const updated = what === 'question'
          ? await store.query('UPDATE unoa.live_question SET hidden_at = now(), hidden_by = $3, hidden_reason = $4 WHERE id = $1 AND session_id = $2 AND hidden_at IS NULL', [uuid(input.itemId), session.id, actor, reason])
          : await store.query(`UPDATE ${table} SET hidden_at = now(), hidden_by = $3 WHERE id = $1 AND session_id = $2 AND hidden_at IS NULL`, [uuid(input.itemId), session.id, actor]);
        ensure(updated.rowCount === 1, 404, 'Élément introuvable ou déjà masqué');
        await audit(store, actor, offering.owner_scope_id, 'live.moderated', correlation, session.id);
        return { sessionId: session.id };
      }
      case 'settings': {
        requireModerator(moderator);
        await store.query('UPDATE unoa.live_session SET lobby = $2, questions_open = $3, chat_open = $4 WHERE id = $1',
          [session.id, flag(input.lobby), flag(input.questionsOpen), flag(input.chatOpen)]);
        return { sessionId: session.id };
      }
      case 'start': {
        requireModerator(moderator);
        ensure(session.state === 'scheduled', 409, 'Séance annulée');
        ensure(!session.started_at, 409, 'Séance déjà commencée');
        await store.query('UPDATE unoa.live_session SET started_at = now() WHERE id = $1', [session.id]);
        await dispatch(store, { event: 'live.started', scopeId: offering.owner_scope_id, recipients: await offeringRecipients(store, offering.id, actor),
          values: { title: session.title }, link: `/apprendre/${offering.id}/salle/${session.id}`, correlation });
        return { sessionId: session.id };
      }
      case 'end': {
        requireModerator(moderator);
        ensure(session.started_at && !session.ended_at, 409, 'Séance non commencée ou déjà close');
        await store.query('UPDATE unoa.live_session SET ended_at = now() WHERE id = $1', [session.id]);
        await store.query("UPDATE unoa.live_hand SET state = 'done', decided_by = $2, decided_at = now() WHERE session_id = $1 AND state IN ('raised', 'speaking')", [session.id, actor]);
        return { sessionId: session.id };
      }
      // The recording joins the course: an imported file of the library, kept with the session.
      case 'recording': {
        requireModerator(moderator);
        const assetId = optional(input.assetId, uuid);
        ensure(assetId, 400, 'Choisissez l’enregistrement dans la médiathèque');
        const { rows } = await store.query(`SELECT 1 FROM unoa.lesson_asset AS asset
          WHERE asset.id = $1 AND asset.archived_at IS NULL AND asset.kind IN ('video', 'audio')
            AND (unoa.scope_within(asset.scope_id, $2) OR unoa.scope_within($2, asset.scope_id))`, [assetId, offering.owner_scope_id]);
        ensure(rows[0], 422, 'Enregistrement absent de la médiathèque de la composante');
        // Nobody who refused the recording may be published without their consent.
        const { rows: [refused] } = await store.query<{ total: number }>("SELECT count(*)::int AS total FROM unoa.live_consent WHERE session_id = $1 AND decision = 'refused'", [session.id]);
        ensure(refused.total === 0, 422, 'Une personne a refusé l’enregistrement : la rediffusion ne peut pas être publiée');
        await store.query('UPDATE unoa.live_session SET replay_asset_id = $2 WHERE id = $1', [session.id, assetId]);
        await audit(store, actor, offering.owner_scope_id, 'live.replay_stored', correlation, session.id);
        return { sessionId: session.id };
      }
      default:
        throw new Problem(404, 'Opération inconnue');
    }
  });
}

/** Sessions of a learner or a teacher: coming, running, past and recorded. */
export async function sessionHistory(settings: IamSettings, actor: string) {
  const { rows } = await database(settings).query<{ id: string; offering_id: string; offering: string; course: string; title: string; starts_at: Date; ends_at: Date;
    state: string; started_at: Date | null; ended_at: Date | null; replay: boolean; role: string; attended: boolean; time_zone: string }>(`
    SELECT session.id, session.offering_id, offering.label AS offering, version.title AS course, session.title, session.starts_at, session.ends_at, session.state,
      session.started_at, session.ended_at, (session.replay_asset_id IS NOT NULL OR session.replay_url IS NOT NULL) AS replay, member.role, offering.time_zone,
      EXISTS (SELECT 1 FROM unoa.live_attendance WHERE session_id = session.id AND account_id = $1 AND first_joined_at IS NOT NULL) AS attended
    FROM unoa.live_session AS session
    JOIN unoa.course_offering AS offering ON offering.id = session.offering_id
    JOIN unoa.course_version AS version ON version.id = offering.course_version_id
    JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.removed_at IS NULL
    ORDER BY session.starts_at DESC LIMIT 200`, [actor]);
  const now = Date.now();
  return {
    coming: rows.filter(item => item.state === 'scheduled' && !item.ended_at && item.starts_at.getTime() > now),
    live: rows.filter(item => item.state === 'scheduled' && !item.ended_at && item.starts_at.getTime() <= now && item.ends_at.getTime() + 30 * 60_000 > now),
    past: rows.filter(item => item.state !== 'scheduled' || item.ended_at !== null || item.ends_at.getTime() + 30 * 60_000 <= now),
  };
}
