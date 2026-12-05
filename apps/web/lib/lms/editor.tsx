'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Markup } from './markup';
import { say, type Said } from '@/lib/i18n/client';
import type { Key } from '@unoa/domain/i18n';

// Lesson editor: a writing pane, a live preview of exactly what the learner
// will read, buttons that insert the markup for people who do not want to
// learn it, and an autosave that keeps the text if the browser closes.

export interface LibraryItem { id: string; kind: string; format: string; title: string; alt_text: string | null }

// Each tool names its own words in the catalogue; the table skeleton is built
// from translated column and cell names so a teacher writing in English does
// not receive a French table to edit.
const tools: { label: Key; title: Key; before: string | ((t: (key: Key) => string) => string); after?: string; block?: boolean }[] = [
  { label: 'edit.tool.heading', title: 'edit.tool.heading_title', before: '## ', block: true },
  { label: 'edit.tool.bold', title: 'edit.tool.bold_title', before: '**', after: '**' },
  { label: 'edit.tool.italic', title: 'edit.tool.italic_title', before: '*', after: '*' },
  { label: 'edit.tool.list', title: 'edit.tool.list_title', before: '- ', block: true },
  { label: 'edit.tool.keypoint', title: 'edit.tool.keypoint_title', before: '> [cle] ', block: true },
  { label: 'edit.tool.warning', title: 'edit.tool.warning_title', before: '> [attention] ', block: true },
  { label: 'edit.tool.formula', title: 'edit.tool.formula_title', before: '$', after: '$' },
  { label: 'edit.tool.formula_block', title: 'edit.tool.formula_block_title', before: '\n$$\n', after: '\n$$\n', block: true },
  { label: 'edit.tool.table', title: 'edit.tool.table_title',
    before: t => `\n| ${t('edit.table.column_a')} | ${t('edit.table.column_b')} |\n| --- | --- |\n| ${t('edit.table.value')} | ${t('edit.table.value')} |\n`, block: true },
  { label: 'edit.tool.link', title: 'edit.tool.link_title', before: t => `[${t('edit.table.link_text')}](https://`, after: ')' },
];

export function LessonEditor({ versionId, lessonId, name = 'body', label, defaultValue = '', rows = 14, library = [], draft, said }: {
  versionId: string; lessonId?: string; name?: string; label: string; defaultValue?: string; rows?: number;
  library?: LibraryItem[]; draft?: { body: string | null; saved_at: string } | null; said: Said;
}) {
  const t = say(said);
  const stamp = new Intl.DateTimeFormat(said.locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: said.timeZone });
  const area = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [preview, setPreview] = useState(true);
  const first = useRef(true);

  const save = useCallback(async (body: string) => {
    setState('saving');
    try {
      const response = await fetch(`/api/v1/lms/course-versions/${versionId}/draft`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: body || null, lessonId: lessonId ?? null }),
      });
      setState(response.ok ? 'saved' : 'failed');
    } catch {
      setState('failed');
    }
  }, [versionId, lessonId]);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const timer = setTimeout(() => void save(value), 2000);
    return () => clearTimeout(timer);
  }, [value, save]);

  const insert = (tool: typeof tools[number]) => {
    const node = area.current;
    if (!node) return;
    const start = node.selectionStart;
    const end = node.selectionEnd;
    const selected = value.slice(start, end);
    const before = typeof tool.before === 'string' ? tool.before : tool.before(t);
    const next = value.slice(0, start) + before + selected + (tool.after ?? '') + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      node.focus();
      const at = start + before.length + selected.length;
      node.setSelectionRange(at, at);
    });
  };

  const insertFile = (item: LibraryItem) => {
    const reference = item.kind === 'image'
      ? `\n![${(item.alt_text ?? item.title).replace(/[[\]]/g, '')}](fichier:${item.id} "${item.title.replace(/"/g, '')}")\n`
      : `\n[${item.title}](${location.origin}/api/v1/lms/files/${item.id})\n`;
    const node = area.current;
    const at = node?.selectionStart ?? value.length;
    setValue(value.slice(0, at) + reference + value.slice(at));
  };

  return (
    <div className="lesson-editor studio-wide">
      <div className="editor-toolbar" role="toolbar" aria-label={t('edit.formatting')}>
        {tools.map(tool => (
          <button key={tool.label} type="button" className="tool-chip" title={t(tool.title)} onClick={() => insert(tool)}>{t(tool.label)}</button>
        ))}
        {library.length > 0 && (
          <select className="tool-chip" aria-label={t('edit.insert_from_library')} value=""
            onChange={event => { const item = library.find(row => row.id === event.target.value); if (item) insertFile(item); }}>
            <option value="">{t('edit.insert_file')}</option>
            {library.map(item => <option key={item.id} value={item.id}>{item.title} ({item.format})</option>)}
          </select>
        )}
        <button type="button" className="tool-chip" aria-pressed={preview} onClick={() => setPreview(!preview)}>{t('edit.preview')}</button>
        <span className="editor-state" role="status">
          {state === 'saving' ? t('edit.saving') : state === 'saved' ? t('edit.draft_saved') : state === 'failed' ? t('edit.draft_not_saved') : ''}
        </span>
      </div>
      {draft?.body && draft.body !== defaultValue && (
        <p className="studio-notice">{t('edit.newer_draft', { at: stamp.format(new Date(draft.saved_at)) })}{' '}
          <button type="button" className="secondary" onClick={() => setValue(draft.body ?? '')}>{t('edit.resume_draft')}</button></p>
      )}
      <div className={preview ? 'editor-panes' : ''}>
        <label className="editor-pane">{label}
          <textarea ref={area} name={name} rows={rows} maxLength={60000} value={value} onChange={event => setValue(event.target.value)} />
        </label>
        {preview && (
          <div className="editor-pane preview" aria-live="polite">
            <p className="eyebrow">{t('edit.student_preview')}</p>
            <div className="preview-body">{value.trim() ? <Markup source={value} /> : <p className="muted">{t('edit.preview_empty')}</p>}</div>
          </div>
        )}
      </div>
    </div>
  );
}
