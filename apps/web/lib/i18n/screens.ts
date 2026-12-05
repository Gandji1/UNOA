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
  'room.joined_line', 'room.no_waiting', 'room.answer_line', 'room.status_line',
  'room.remove', 'room.removed_by_moderation', 'room.running',
  'room.speaking', 'room.waiting', 'state.refused_lc',
];

export const editorKeys: readonly Key[] = [
  'edit.tool.heading', 'edit.tool.heading_title', 'edit.tool.bold', 'edit.tool.bold_title',
  'edit.tool.italic', 'edit.tool.italic_title', 'edit.tool.list', 'edit.tool.list_title',
  'edit.tool.keypoint', 'edit.tool.keypoint_title', 'edit.tool.warning', 'edit.tool.warning_title',
  'edit.tool.formula', 'edit.tool.formula_title', 'edit.tool.formula_block', 'edit.tool.formula_block_title',
  'edit.tool.table', 'edit.tool.table_title', 'edit.tool.link', 'edit.tool.link_title',
  'edit.table.column_a', 'edit.table.column_b', 'edit.table.value', 'edit.table.link_text',
  'edit.formatting', 'edit.insert_from_library', 'edit.insert_file', 'edit.preview',
  'edit.saving', 'edit.draft_saved', 'edit.draft_not_saved', 'edit.newer_draft',
  'edit.resume_draft', 'edit.student_preview', 'edit.preview_empty',
];

export const playerKeys: readonly Key[] = ['player.captions', 'player.chapters', 'player.speed', 'player.resume_at', 'player.watched'];
