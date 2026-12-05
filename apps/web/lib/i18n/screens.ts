import type { Key } from '@unoa/domain/i18n';

// Words a client component needs.
//
// A module marked 'use client' exports client references, not values, so a
// server component cannot read a list declared there. The lists live here, in
// a module both sides may read, and the page passes the translated words down
// (see `dictate` and `lib/i18n/client`).

export const roomKeys: readonly Key[] = [
  'act.authorise', 'act.refuse', 'act.reply',
  'common.hide', 'common.message', 'common.send',
  'empty.no_message', 'role.participant', 'room.admissions',
  'room.admitted', 'room.answer_prompt', 'room.ask',
  'room.back_to_course', 'room.connecting', 'room.done_speaking',
  'room.ended', 'room.exchanges', 'room.excluded',
  'room.finish', 'room.give_floor', 'room.hidden_f',
  'room.in_room', 'room.join', 'room.knock',
  'room.lower_hand', 'room.message_hidden', 'room.no_hand',
  'room.no_provider', 'room.no_question', 'room.no_script',
  'room.not_open', 'room.off_topic', 'room.offline',
  'room.opens_before', 'room.question_hidden', 'room.questions',
  'room.raise_hand', 'room.refused', 'room.refused_by_moderation',
  'room.remove', 'room.removed_by_moderation', 'room.running',
  'room.speaking', 'room.waiting', 'state.refused_lc',
];

export const playerKeys: readonly Key[] = ['player.captions', 'player.chapters', 'player.speed'];
