'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Markup } from './markup';

// Lesson editor: a writing pane, a live preview of exactly what the learner
// will read, buttons that insert the markup for people who do not want to
// learn it, and an autosave that keeps the text if the browser closes.

export interface LibraryItem { id: string; kind: string; format: string; title: string; alt_text: string | null }

const tools: { label: string; title: string; before: string; after?: string; block?: boolean }[] = [
  { label: 'Titre', title: 'Titre de section', before: '## ', block: true },
  { label: 'Gras', title: 'Texte en gras', before: '**', after: '**' },
  { label: 'Italique', title: 'Texte en italique', before: '*', after: '*' },
  { label: 'Liste', title: 'Liste à puces', before: '- ', block: true },
  { label: 'À retenir', title: 'Encadré « à retenir »', before: '> [cle] ', block: true },
  { label: 'Attention', title: 'Encadré d’avertissement', before: '> [attention] ', block: true },
  { label: 'Formule', title: 'Formule scientifique (TeX)', before: '$', after: '$' },
  { label: 'Formule centrée', title: 'Formule mise en évidence', before: '\n$$\n', after: '\n$$\n', block: true },
  { label: 'Tableau', title: 'Tableau', before: '\n| Colonne A | Colonne B |\n| --- | --- |\n| valeur | valeur |\n', block: true },
  { label: 'Lien', title: 'Lien vers une page', before: '[texte](https://', after: ')' },
];

export function LessonEditor({ versionId, lessonId, name = 'body', label, defaultValue = '', rows = 14, library = [], draft }: {
  versionId: string; lessonId?: string; name?: string; label: string; defaultValue?: string; rows?: number;
  library?: LibraryItem[]; draft?: { body: string | null; saved_at: string } | null;
}) {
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
    const next = value.slice(0, start) + tool.before + selected + (tool.after ?? '') + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      node.focus();
      const at = start + tool.before.length + selected.length;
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
      <div className="editor-toolbar" role="toolbar" aria-label="Mise en forme">
        {tools.map(tool => (
          <button key={tool.label} type="button" className="tool-chip" title={tool.title} onClick={() => insert(tool)}>{tool.label}</button>
        ))}
        {library.length > 0 && (
          <select className="tool-chip" aria-label="Insérer un fichier de la médiathèque" value=""
            onChange={event => { const item = library.find(row => row.id === event.target.value); if (item) insertFile(item); }}>
            <option value="">Insérer un fichier…</option>
            {library.map(item => <option key={item.id} value={item.id}>{item.title} ({item.format})</option>)}
          </select>
        )}
        <button type="button" className="tool-chip" aria-pressed={preview} onClick={() => setPreview(!preview)}>Aperçu</button>
        <span className="editor-state" role="status">
          {state === 'saving' ? 'Enregistrement…' : state === 'saved' ? 'Brouillon enregistré' : state === 'failed' ? 'Brouillon non enregistré' : ''}
        </span>
      </div>
      {draft?.body && draft.body !== defaultValue && (
        <p className="studio-notice">Un brouillon plus récent existe ({new Date(draft.saved_at).toLocaleString('fr-FR')}).{' '}
          <button type="button" className="secondary" onClick={() => setValue(draft.body ?? '')}>Reprendre le brouillon</button></p>
      )}
      <div className={preview ? 'editor-panes' : ''}>
        <label className="editor-pane">{label}
          <textarea ref={area} name={name} rows={rows} maxLength={60000} value={value} onChange={event => setValue(event.target.value)} />
        </label>
        {preview && (
          <div className="editor-pane preview" aria-live="polite">
            <p className="eyebrow">Aperçu pour l’étudiant</p>
            <div className="preview-body">{value.trim() ? <Markup source={value} /> : <p className="muted">La leçon apparaîtra ici au fil de la saisie.</p>}</div>
          </div>
        )}
      </div>
    </div>
  );
}
